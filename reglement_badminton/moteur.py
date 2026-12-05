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

# Expansions de vocabulaire (forme normalisée -> mots ajoutés à la requête).
SYNONYMES = {
    "ja": "juge arbitre",
    "jugearbitre": "juge arbitre",
    "wo": "forfait",
    "tds": "tete serie",
    "cdf": "championnat france",
    "icn": "interclubs",
    "interclub": "interclubs",
    "cej": "circuit elite jeunes",
    "bac": "brassage accession",
    "dh": "double hommes",
    "dd": "double dames",
    "dx": "double mixte",
    "sh": "simple hommes",
    "sd": "simple dames",
    "mixte": "double mixte",
    "tenue": "tenue vestimentaire",
    "maillot": "tenue",
    "short": "tenue",
    "jupe": "tenue",
    "plume": "volant",
    "plumes": "volant",
    "pause": "intervalle",
    "repos": "intervalle",
    "coach": "conseil entraineur",
    "coaching": "conseil entraineur",
    "coacher": "conseil entraineur",
    "entraineur": "conseiller",
    "telephone": "appareil electronique",
    "portable": "appareil electronique",
    "blessure": "blesse medical",
    "blesse": "blessure medical",
    "certificat": "medical",
    "retard": "appel terrain forfait",
    "absent": "forfait",
    "absence": "forfait",
    "jaune": "carton avertissement",
    "rouge": "carton faute",
    "noir": "carton disqualification",
    "carton": "avertissement sanction",
    "sanction": "penalite",
    "amende": "penalite",
    "suspension": "sanction",
    "surclassement": "surclasse categorie",
    "surclasser": "surclassement categorie",
    "age": "categorie",
    "poussin": "categorie age",
    "benjamin": "categorie age",
    "minime": "categorie age",
    "cadet": "categorie age",
    "junior": "categorie age",
    "senior": "categorie age",
    "veteran": "categorie age",
    "score": "point set",
    "points": "point score",
    "set": "jeu",
    "manche": "jeu set",
    "faute": "faute",
    "serveur": "service",
    "servir": "service",
    "let": "let",
    "classement": "classement cote",
    "cpph": "classement points",
    "inscription": "engagement",
    "inscrire": "engagement",
    "inscrit": "engagement",
    "reclamation": "litige",
    "contestation": "reclamation litige",
    "arbitre": "officiel",
}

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


def jetons(texte: str, etendre: bool = False) -> list[str]:
    resultat = []
    for mot in mots(texte):
        if mot in MOTS_VIDES or (len(mot) < 2 and not mot.isdigit()):
            continue
        resultat.append(raciner(mot))
        if etendre and mot in SYNONYMES:
            resultat.extend(raciner(m) for m in mots(SYNONYMES[mot]) if m not in MOTS_VIDES)
    return resultat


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

    def __init__(self, corpus: dict):
        self.corpus = corpus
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

    @classmethod
    def depuis_fichier(cls, chemin: Path) -> "Moteur":
        return cls(json.loads(Path(chemin).read_text(encoding="utf-8")))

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

    def interroger(self, question: str, nombre: int = 6, documents: set[str] | None = None) -> dict:
        originaux = jetons(question)
        etendus = jetons(question, etendre=True)
        # Les mots de la question pèsent plus que les synonymes ajoutés.
        termes = Counter({t: 1.0 for t in etendus})
        for t in originaux:
            termes[t] = 1.0 + 0.5 * (originaux.count(t) - 1) + 1.0
        # Bonus si la question cite un numéro d'article ou de règle (ex. « 9.1.2 »).
        numeros = re.findall(r"\b\d+(?:\.\d+)+\b", question)
        scores = self._scores(termes, documents)
        for i, s in list(scores.items()):
            p = self.passages[i]
            couverture = len({t for t in originaux if t in p.jetons}) / max(len(set(originaux)), 1)
            bonus = 1 + 0.6 * couverture
            if any(re.search(r"(^|\s)" + re.escape(n) + r"\.?\s", p.texte) for n in numeros):
                bonus *= 1.8
            scores[i] = s * bonus
        meilleurs = sorted(scores, key=scores.get, reverse=True)[:nombre]
        if not meilleurs:
            return {"question": question, "reponse_courte": [], "passages": [], "termes": []}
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
        return {
            "question": question,
            "reponse_courte": self._phrases_cles(meilleurs[:3], termes),
            "passages": resultats,
            "termes": sorted({m for m in mots(question) if m not in MOTS_VIDES and len(m) > 2}),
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
