"""Moteur de questions-réponses 100 % local.

Principe :
1. chaque texte est découpé en passages (en suivant la numérotation des
   articles : « 2.12.1. », « 16.7. », « Article 5 »…) ;
2. les questions et les passages sont normalisés (minuscules, sans accents,
   mots vides retirés, racinisation légère du français, synonymes du
   badminton) ;
3. les passages sont classés avec l'algorithme BM25 ;
4. les phrases les plus pertinentes des meilleurs passages forment la
   « réponse courte ».

Aucune donnée ne quitte l'ordinateur.
"""

from __future__ import annotations

import json
import math
import re
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path

# ---------------------------------------------------------------------------
# Normalisation du texte
# ---------------------------------------------------------------------------

MOTS_VIDES = set(
    """a afin ai aie aient ainsi alors au aucun aucune aupres auquel aura aurait aussi autre autres aux auxquels avant avec avoir
    c ca car ce ceci cela celle celles celui ces cet cette ceux chaque chez ci comme comment d dans de des deja doit doivent
    donc dont du elle elles en encore entre est et etaient etait etant ete etre eu eux faire fait faut il ils j je jusqu l la
    laquelle le lequel les lesquels leur leurs lors lorsqu lorsque lui m ma mais me meme memes mes moi mon n ne ni non nos
    notre nous on ont ou par parce pas peu peut peuvent plus pour pourquoi pouvez puis qu quand que quel quelle quelles quels
    qui quoi s sa sans se selon ses si soit son sont sous sur t ta te tes toi ton tous tout toute toutes tres tu un une unes
    uns vers vos votre vous y est-ce quoi combien faut-il peut-on dois-je puis-je ai-je""".split()
)

_SUFFIXES = (
    "issements", "issement", "ements", "ement", "ations", "ation", "itions", "ition", "atrices", "atrice", "ateurs",
    "ateur", "euses", "euse", "eurs", "eur", "ances", "ance", "ences", "ence", "ables", "able", "ibles", "ible",
    "iques", "ique", "ismes", "isme", "istes", "iste", "ites", "ite", "ives", "ive", "ifs", "if", "ees", "ee",
    "ers", "er", "ez", "es", "e", "s", "x",
)


def sans_accents(texte: str) -> str:
    decompose = unicodedata.normalize("NFD", texte)
    return "".join(c for c in decompose if unicodedata.category(c) != "Mn")


def raciner(mot: str) -> str:
    """Racinisation très légère : suffit pour rapprocher pluriels et dérivés."""
    if len(mot) > 3 and mot[-1] in "sx" and not mot[-2] in "su":
        mot = mot[:-1]
    for suffixe in _SUFFIXES:
        if mot.endswith(suffixe) and len(mot) - len(suffixe) >= 4:
            return mot[: -len(suffixe)]
    return mot


_MOT = re.compile(r"[a-z0-9]+")


def mots(texte: str) -> list[str]:
    return _MOT.findall(sans_accents(texte.lower()).replace("'", " ").replace("-", ""))


def utile(mot: str) -> bool:
    return mot not in MOTS_VIDES and (len(mot) >= 2 or mot.isdigit())


def jetons(texte: str) -> list[str]:
    return [raciner(mot) for mot in mots(texte) if utile(mot)]


# ---------------------------------------------------------------------------
# Synonymes (statique/synonymes.json, commun avec la version en ligne)
# ---------------------------------------------------------------------------

FICHIER_SYNONYMES = Path(__file__).resolve().parent / "statique" / "synonymes.json"


def singulier(mot: str) -> str:
    """Retire seulement la marque du pluriel : les clés du dictionnaire ne sont pas racinisées, pour éviter
    les confusions (« porte » ≠ « portable »)."""
    if len(mot) > 3 and mot[-1] == "x" or len(mot) > 3 and mot[-1] == "s" and mot[-2] != "s":
        return mot[:-1]
    return mot


def cle_expression(texte: str) -> str:
    """Forme comparable d'une expression (« bandes sportives » = « bande sportive »)."""
    return " ".join(singulier(m) for m in mots(texte))


def charger_synonymes(*fichiers: Path | None) -> dict:
    """Compile les dictionnaires : {"table": {clé: {racine ajoutée: poids}}}.

    Un synonyme d'un seul mot pèse 1 ; les mots d'une expression (« bande sportive ») pèsent 0,5 chacun,
    car isolés ils sont ambigus (« bande » blanche du filet)."""
    table: dict[str, dict[str, float]] = defaultdict(dict)

    def ajouter(cle: str, texte: str, poids: float | None = None) -> None:
        racines = jetons(texte)
        poids = poids if poids is not None else (1.0 if len(racines) == 1 else 0.5)
        for r in racines:
            if r not in cle.split():
                table[cle][r] = max(table[cle].get(r, 0.0), poids)

    for fichier in fichiers:
        if not fichier or not Path(fichier).is_file():
            continue
        donnees = json.loads(Path(fichier).read_text(encoding="utf-8"))
        for groupe in donnees.get("groupes", []):
            for expression in groupe:
                for autre in groupe:
                    if autre != expression:
                        ajouter(cle_expression(expression), autre)
        for expression, ajout in donnees.get("associations", {}).items():
            ajouter(cle_expression(expression), ajout, 1.0)  # mots-clés à chercher : chacun compte
    compilee = {cle: dict(sorted(ajouts.items())) for cle, ajouts in sorted(table.items()) if cle and ajouts}
    return {"table": compilee}


SYNONYMES = charger_synonymes(FICHIER_SYNONYMES)


def formes_des_textes(textes) -> dict[str, str]:
    """Pour chaque racine, le mot (avec ses accents) le plus fréquent dans les textes : affichage lisible."""
    compte: Counter = Counter()
    for texte in textes:
        for mot in re.findall(r"[^\W\d_]+(?:-[^\W\d_]+)*", texte.lower()):
            normal = mots(mot)
            if len(normal) == 1 and utile(normal[0]):
                compte[(raciner(normal[0]), mot)] += 1
    formes: dict[str, str] = {}
    for (racine, mot), _ in sorted(compte.items(), key=lambda e: (-e[1], e[0])):
        formes.setdefault(racine, mot)
    return formes


def distance(a: str, b: str, limite: int) -> int:
    """Distance d'édition (insertion, suppression, substitution, inversion de deux lettres), bornée par limite + 1."""
    if abs(len(a) - len(b)) > limite:
        return limite + 1
    avant, ligne = None, list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        nouvelle = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            cout = 0 if a[i - 1] == b[j - 1] else 1
            nouvelle[j] = min(ligne[j] + 1, nouvelle[j - 1] + 1, ligne[j - 1] + cout)
            if avant is not None and i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                nouvelle[j] = min(nouvelle[j], avant[j - 2] + 1)
        if min(nouvelle) > limite:
            return limite + 1
        avant, ligne = ligne, nouvelle
    return min(ligne[-1], limite + 1)


# ---------------------------------------------------------------------------
# Découpage en passages
# ---------------------------------------------------------------------------

# « 2.12.1. Dispositions générales », « 16. LES OFFICIELS… », « Article 5 - … »
_TITRE = re.compile(r"^(?:(?:Article|Art\.)\s*\d+[\w.]*|\d{1,2}\.(?:\d{1,2}\.?){0,4})\s+[«\[(A-ZÀ-Ý]")
TAILLE_CIBLE = 900  # caractères par passage (approx.)


@dataclass
class Passage:
    doc_id: str
    doc_titre: str
    page: int  # numéro de page (1 = première)
    titres: list[str]  # fil d'Ariane des titres d'articles
    texte: str
    jetons: Counter = field(default_factory=Counter)
    longueur: int = 0


def _est_titre(ligne: str) -> bool:
    """Ligne qui commence une nouvelle subdivision numérotée."""
    return bool(_TITRE.match(ligne)) and not ligne.rstrip().endswith((";", ","))


def _est_intitule(ligne: str) -> bool:
    """Intitulé court (« 2.12. Participation ») plutôt que phrase numérotée."""
    return len(ligne) <= 90 and (not ligne.endswith(".") or len(ligne.split()) <= 6) and "[" not in ligne


def _niveau(ligne: str) -> int:
    numero = ligne.split()[0].rstrip(".")
    if numero.lower().startswith("art"):
        return 1
    return numero.count(".") + 1


def decouper(document: dict) -> list[Passage]:
    passages: list[Passage] = []
    pile: list[tuple[int, str]] = []  # titres courants (niveau, texte)
    tampon: list[str] = []
    page_debut = 1

    def vider(page_courante: int) -> None:
        nonlocal tampon, page_debut
        texte = "\n".join(tampon).strip()
        if len(texte) > 40:
            passages.append(Passage(document["id"], document["titre"], page_debut, [t for _, t in pile], texte))
        tampon = []
        page_debut = page_courante

    for numero_page, contenu in enumerate(document["pages"], 1):
        if not tampon:
            page_debut = numero_page
        for ligne in contenu.split("\n"):
            ligne = ligne.strip()
            if not ligne:
                continue
            if _est_titre(ligne) and "…" not in ligne:
                taille = sum(len(l) for l in tampon)
                niveau = _niveau(ligne)
                # Nouveau passage si le tampon est assez rempli ou si l'on change d'article principal.
                if taille >= TAILLE_CIBLE or (niveau <= 2 and taille > 250):
                    vider(numero_page)
                while pile and pile[-1][0] >= niveau:
                    pile.pop()
                if _est_intitule(ligne):
                    pile.append((niveau, ligne))
            elif sum(len(l) for l in tampon) >= TAILLE_CIBLE * 1.6:
                vider(numero_page)
            tampon.append(ligne)
        if sum(len(l) for l in tampon) >= TAILLE_CIBLE:
            vider(numero_page + 1)
    vider(len(document["pages"]))
    return passages


# ---------------------------------------------------------------------------
# Index BM25
# ---------------------------------------------------------------------------

_PHRASE = re.compile(r"(?<=[.;:!?])\s+|\n(?=\d+(?:\.\d+)*\.?\s)|\n(?=[•\-–] )")


class Moteur:
    K1 = 1.4
    B = 0.7

    def __init__(self, corpus: dict, synonymes: dict | None = None):
        self.corpus = corpus
        self.synonymes = synonymes or SYNONYMES
        self.taille_expressions = max((len(c.split()) for c in self.synonymes["table"]), default=1)
        self.documents = {d["id"]: d for d in corpus["documents"]}
        self.passages: list[Passage] = []
        for document in corpus["documents"]:
            self.passages.extend(decouper(document))
        frequence_doc: Counter = Counter()
        for p in self.passages:
            # Le titre du document et les titres d'articles comptent double.
            contexte = " ".join(p.titres) + " " + p.doc_titre
            p.jetons = Counter(jetons(p.texte)) + Counter(jetons(contexte) * 2)
            p.longueur = sum(p.jetons.values())
            frequence_doc.update(p.jetons.keys())
        n = len(self.passages)
        self.idf = {t: math.log(1 + (n - f + 0.5) / (f + 0.5)) for t, f in frequence_doc.items()}
        self.longueur_moyenne = sum(p.longueur for p in self.passages) / max(n, 1)
        self.index: dict[str, list[int]] = defaultdict(list)
        for i, p in enumerate(self.passages):
            for t in p.jetons:
                self.index[t].append(i)
        # Vocabulaire des textes, pour corriger les fautes de frappe.
        self.vocabulaire = sorted(t for t in self.idf if len(t) >= 4 and not t.isdigit())
        self.formes = formes_des_textes(p.texte for p in self.passages)

    @classmethod
    def depuis_fichier(cls, chemin: Path, synonymes: dict | None = None) -> "Moteur":
        return cls(json.loads(Path(chemin).read_text(encoding="utf-8")), synonymes)

    # -- recherche -----------------------------------------------------------

    def _scores(self, termes: Counter, documents: set[str] | None) -> dict[int, float]:
        scores: dict[int, float] = defaultdict(float)
        for terme, poids_requete in termes.items():
            idf = self.idf.get(terme)
            if idf is None:
                continue
            for i in self.index[terme]:
                p = self.passages[i]
                if documents and p.doc_id not in documents:
                    continue
                tf = p.jetons[terme]
                norme = tf + self.K1 * (1 - self.B + self.B * p.longueur / self.longueur_moyenne)
                scores[i] += poids_requete * idf * tf * (self.K1 + 1) / norme
        return scores

    def corriger(self, racine: str) -> list[str]:
        """Mots des textes les plus proches d'un mot inconnu (faute de frappe) : 2 au plus."""
        limite = 1 if len(racine) < 8 else 2
        meilleurs, record = [], limite + 1
        for t in self.vocabulaire:
            if t[0] != racine[0] or abs(len(t) - len(racine)) > limite:
                continue
            d = distance(racine, t, limite)
            if d < record:
                meilleurs, record = [t], d
            elif d == record:
                meilleurs.append(t)
        return sorted(meilleurs, key=lambda t: (self.idf[t], t))[:2] if record <= limite else []

    def analyser(self, question: str) -> dict:
        """Termes pondérés de la requête : mots de la question, synonymes, corrections ; et « concepts » à trouver."""
        table = self.synonymes["table"]
        liste = mots(question)
        racines = [raciner(m) for m in liste]
        cles = [singulier(m) for m in liste]
        gardes = [utile(m) for m in liste]
        couverts = [False] * len(liste)
        termes: dict[str, float] = {}
        concepts: list[tuple[set, set]] = []  # (racines de la question, alternatives)
        corrections: list[list] = []

        def fixer(terme: str, poids: float) -> None:
            termes[terme] = max(termes.get(terme, 0.0), poids)

        # 1. expressions de plusieurs mots (« bande sportive »), les plus longues d'abord
        for taille in range(self.taille_expressions, 1, -1):
            for i in range(len(liste) - taille + 1):
                ajouts = table.get(" ".join(cles[i:i + taille]))
                if ajouts is None:
                    continue
                propres = {racines[j] for j in range(i, i + taille) if gardes[j]}
                concepts.append((propres, {t for t, w in ajouts.items() if w >= 1}))
                for j in range(i, i + taille):
                    couverts[j] = True
                for t, w in ajouts.items():
                    fixer(t, w)
        # 2. mots isolés
        compte = Counter(r for r, g, c in zip(racines, gardes, couverts) if g and not c)
        for r, k, g, c in zip(racines, cles, gardes, couverts):
            if not g:
                continue
            fixer(r, 2.0 + 0.5 * (compte[r] - 1) if not c else 1.0)
            ajouts = table.get(k, {})
            for t, w in ajouts.items():
                fixer(t, w)
            alternatives = [t for t, w in ajouts.items() if w >= 1]
            if not c and r not in self.idf and k not in table and len(r) >= 5 and not r.isdigit():
                proches = self.corriger(r)
                if proches:
                    corrections.append([r, proches])
                for t in proches:
                    fixer(t, 1.5)
                alternatives += proches
            if not c:
                concepts.append(({r}, set(alternatives)))
        return {"termes": termes, "concepts": concepts, "corrections": corrections}

    def _confiance(self, i: int, brut: float, analyse: dict) -> dict:
        """Indice de confiance de la recherche (0-95 %) : part des notions de la question retrouvées dans le meilleur
        passage (pondérée par la rareté des mots) et force de la correspondance."""
        if not analyse["concepts"]:
            return {"pourcentage": 0, "niveau": "faible", "trouves": 0, "total": 0}
        jetons_p = self.passages[i].jetons
        idf_moyen = sum(self.idf.values()) / max(len(self.idf), 1)
        total = obtenu = ideal = 0.0
        trouves = 0
        for propres, alternatives in analyse["concepts"]:
            poids = max([self.idf[t] for t in propres | alternatives if t in self.idf] or [idf_moyen])
            total += poids
            if propres & jetons_p.keys():
                obtenu += poids
                trouves += 1
            elif alternatives & jetons_p.keys():
                obtenu += 0.85 * poids
                trouves += 1
            ideal += max([analyse["termes"].get(t, 0) * self.idf[t] for t in propres | alternatives if t in self.idf] or [0])
        couverture = obtenu / total
        force = min(1.0, brut / ideal) if ideal else 0.0
        pourcentage = math.floor(95 * couverture * (0.55 + 0.45 * force) + 0.5)
        niveau = "élevée" if pourcentage >= 70 else "moyenne" if pourcentage >= 40 else "faible"
        return {"pourcentage": pourcentage, "niveau": niveau, "trouves": trouves, "total": len(analyse["concepts"])}

    def interroger(self, question: str, nombre: int = 6, documents: set[str] | None = None) -> dict:
        analyse = self.analyser(question)
        termes = analyse["termes"]
        # Bonus si la question cite un numéro d'article ou de règle (ex. « 9.1.2 »).
        numeros = re.findall(r"\b\d+(?:\.\d+)+\b", question)
        bruts = self._scores(termes, documents)
        scores = {}
        for i, s in bruts.items():
            p = self.passages[i]
            trouves = sum(1 for propres, autres in analyse["concepts"] if (propres | autres) & p.jetons.keys())
            bonus = 1 + 0.6 * trouves / max(len(analyse["concepts"]), 1)
            if any(re.search(r"(^|\s)" + re.escape(n) + r"\.?\s", p.texte) for n in numeros):
                bonus *= 1.8
            scores[i] = s * bonus
        meilleurs = sorted(scores, key=scores.get, reverse=True)[:nombre]
        if not meilleurs:
            return {"question": question, "reponse_courte": [], "passages": [], "termes": [], "elargissement": [],
                    "corrections": [],
                    "confiance": {"pourcentage": 0, "niveau": "faible", "trouves": 0, "total": len(analyse["concepts"])}}
        maximum = scores[meilleurs[0]]
        resultats = []
        for i in meilleurs:
            p = self.passages[i]
            resultats.append(
                {
                    "doc_id": p.doc_id,
                    "doc_titre": p.doc_titre,
                    "categorie": self.documents[p.doc_id]["categorie"],
                    "page": p.page,
                    "titres": p.titres,
                    "texte": p.texte,
                    "pertinence": round(100 * scores[i] / maximum),
                }
            )
        # Mots ajoutés par les synonymes ou les corrections, présents dans les passages trouvés.
        originaux = {r for propres, _ in analyse["concepts"] for r in propres}
        presents = set().union(*(self.passages[i].jetons.keys() for i in meilleurs))
        formes = self.formes
        elargissement = sorted({formes.get(t, t) for t, w in termes.items() if w >= 1 and t not in originaux and t in presents})
        corrections = [[mot, [formes.get(t, t) for t in proches]] for mot, proches in analyse["corrections"]]
        return {
            "question": question,
            "reponse_courte": self._phrases_cles(meilleurs[:3], termes),
            "passages": resultats,
            "termes": sorted({m for m in mots(question) if utile(m) and len(m) > 2}
                             | {partie for e in elargissement for partie in e.split("-") if len(partie) > 2}),
            "elargissement": elargissement,
            "corrections": corrections,
            "confiance": self._confiance(meilleurs[0], bruts[meilleurs[0]], analyse),
        }

    def _phrases_cles(self, indices: list[int], termes: Counter, maximum: int = 3) -> list[dict]:
        """Phrases des meilleurs passages qui contiennent le plus de termes de la question."""
        candidates = []
        for rang, i in enumerate(indices):
            p = self.passages[i]
            for phrase in _PHRASE.split(p.texte):
                phrase = " ".join(phrase.split())
                if not 30 <= len(phrase) <= 600:
                    continue
                presents = set(jetons(phrase)) & set(termes)
                if not presents:
                    continue
                score = sum(termes[t] * self.idf.get(t, 0) for t in presents) / (1 + 0.15 * rang)
                score /= math.log(len(phrase) + 20) / 4
                candidates.append((score, phrase, p))
        candidates.sort(key=lambda c: c[0], reverse=True)
        choisies, vues = [], set()
        for score, phrase, p in candidates:
            if phrase in vues:
                continue
            vues.add(phrase)
            choisies.append({"texte": phrase, "doc_id": p.doc_id, "doc_titre": p.doc_titre, "page": p.page,
                             "article": p.titres[-1] if p.titres else ""})
            if len(choisies) == maximum:
                break
        return choisies
