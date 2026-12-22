"""Réponse rédigée et recherche assistée par une IA (optionnel).

Tous les fournisseurs parlent l'API compatible OpenAI (``/models`` et
``/chat/completions``) :

- **local** : Ollama sur cet ordinateur, dans Docker ou sur une autre machine ;
- **gemini** : Google Gemini (clé d'API Google AI Studio) ;
- **openai**, **mistral** : avec une clé d'API ;
- **autre** : tout serveur compatible OpenAI (LM Studio, vLLM, OpenRouter…).

La liste des fournisseurs et les consignes données à l'IA sont dans
``statique/ia_config.json``, partagé avec la version en ligne (``ia.js``).

Chaque fournisseur garde ses propres réglages (adresse, clé, modèle) dans
``config_ia.json`` (dossier de données). Priorité des réglages, du plus fort au
plus faible :
1. ligne de commande : ``--ia-fournisseur``, ``--ia-url``, ``--ia-cle``, ``--ia-modele`` ;
2. réglages faits dans l'application (``config_ia.json``) ;
3. variables d'environnement : ``REGLEMENT_IA_FOURNISSEUR``, ``REGLEMENT_IA_URL``,
   ``REGLEMENT_IA_CLE``, ``REGLEMENT_IA_MODELE``, ``GEMINI_API_KEY``.

Sans IA configurée, l'application fonctionne normalement (recherche seule).
"""

from __future__ import annotations

import json
import os
import re
import threading
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from . import chemins, reseau

CONFIG = json.loads((Path(__file__).resolve().parent / "statique" / "ia_config.json").read_text(encoding="utf-8"))
FOURNISSEURS = {f["id"]: f for f in CONFIG["fournisseurs"]}
RELAYABLES = ("gemini", "openai", "mistral")


def lire_relais() -> str:
    """Adresse du relais en ligne (statique/config.js, renseignée à la construction de la release)."""
    try:
        texte = (Path(__file__).resolve().parent / "statique" / "config.js").read_text(encoding="utf-8")
        trouve = re.search(r'relais:\s*"([^"]*)"', texte)
        return trouve.group(1).rstrip("/") if trouve else ""
    except OSError:
        return ""


RELAIS = lire_relais()
URL_PAR_DEFAUT = FOURNISSEURS["local"]["url"]


def normaliser_url(url: str, defaut: str = URL_PAR_DEFAUT) -> str:
    """Accepte « 192.168.1.20:11434 », « http://hote:11434 » ou « http://hote:11434/v1 »."""
    url = (url or "").strip().rstrip("/")
    if not url:
        return defaut
    if "://" not in url:
        url = "http://" + url
    morceaux = urllib.parse.urlsplit(url)
    if morceaux.scheme not in ("http", "https") or not morceaux.hostname:
        raise ValueError(f"adresse invalide : {url}")
    if not morceaux.path:  # Ollama expose l'API OpenAI sous /v1
        url += "/v1"
    return url


def filtrer_modeles(identifiants: list[str]) -> list[str]:
    """Garde les modèles de conversation (pas d'images, d'audio, d'embeddings…)."""
    exclus = CONFIG["modeles_exclus"]
    propres = {i.removeprefix("models/") for i in identifiants}
    return sorted(m for m in propres if not any(e in m.lower() for e in exclus))


def modele_prefere(fournisseur: str, disponibles: list[str]) -> str:
    """Modèle proposé par défaut : le premier qui correspond aux préférences du fournisseur."""
    for prefere in FOURNISSEURS[fournisseur].get("preferes", []):
        for m in disponibles:
            if m == prefere:
                return m
        for m in disponibles:
            if prefere in m and "lite" not in m and "preview" not in m:
                return m
    return disponibles[0] if disponibles else ""


def formater_extraits(question: str, passages: list[dict]) -> str:
    extraits = []
    for i, p in enumerate(passages, 1):
        article = f" — {p['titres'][-1]}" if p["titres"] else ""
        extraits.append(f"[{i}] {p['doc_titre']}{article} (page {p['page']})\n{p['texte']}")
    return "Extraits du règlement :\n\n" + "\n\n".join(extraits) + f"\n\nQuestion du juge-arbitre : {question}"


def message_erreur(statut: int, texte: str, adresse: str, fournisseur: dict) -> str:
    """Message lisible à partir d'une erreur HTTP (format d'erreur de Google, d'OpenAI…)."""
    detail = texte[:300]
    try:
        d = json.loads(texte)
        if isinstance(d, list) and d:
            d = d[0]
        erreur = d.get("error") if isinstance(d, dict) else None
        detail = (erreur.get("message") if isinstance(erreur, dict) else erreur) or d.get("message") or detail
    except (ValueError, AttributeError):
        pass
    if statut in (400, 401, 403) and re.search(r"key|clé|auth|token|unauthori|permission|credential", str(detail), re.I):
        return f"{fournisseur['nom']} a refusé la clé d'API (HTTP {statut} : {detail}). {fournisseur.get('conseil_cle_refusee', '')}".strip()
    return f"HTTP {statut} sur {adresse} : {detail}"


def nettoyer_mots_cles(texte: str) -> str:
    ligne = next((l for l in texte.strip().splitlines() if l.strip()), "")
    ligne = re.sub(r"[^\w\s'-]", " ", ligne)
    return " ".join(ligne.split())[:200]


class ConfigIA:
    """Réglages de l'IA (un jeu de réglages par fournisseur), partagés par le serveur web."""

    def __init__(self, url: str | None = None, cle: str | None = None, modele: str | None = None,
                 fichier: Path | None = None, fournisseur: str | None = None):
        self.fichier = fichier or chemins.fichier_config_ia()
        self._verrou = threading.Lock()
        self._modeles: dict[str, list[str]] = {}
        self.reglages = {i: {"url": "", "cle": "", "modele": ""} for i in FOURNISSEURS}
        self.actif = "local"
        self.relais = RELAIS
        self.via_relais = True        # passer par le relais en ligne quand il existe
        self._cle_serveur: list[str] | None = None

        # 3. Variables d'environnement
        env = os.environ.get
        self._fusionner("local", {"url": env("REGLEMENT_IA_URL", ""), "cle": env("REGLEMENT_IA_CLE", ""),
                                  "modele": env("REGLEMENT_IA_MODELE", "")})
        self._fusionner("gemini", {"cle": env("GEMINI_API_KEY", "") or env("GOOGLE_API_KEY", "")})
        if env("REGLEMENT_IA_FOURNISSEUR", "") in FOURNISSEURS:
            self.actif = env("REGLEMENT_IA_FOURNISSEUR")

        # 2. Réglages enregistrés dans l'application
        if self.fichier.exists():
            try:
                enregistre = json.loads(self.fichier.read_text(encoding="utf-8"))
                if "fournisseurs" in enregistre:
                    for ident, valeurs in enregistre["fournisseurs"].items():
                        if ident in FOURNISSEURS and isinstance(valeurs, dict):
                            self._fusionner(ident, valeurs)
                    if enregistre.get("actif") in FOURNISSEURS:
                        self.actif = enregistre["actif"]
                    if isinstance(enregistre.get("via_relais"), bool):
                        self.via_relais = enregistre["via_relais"]
                else:  # ancien format (un seul serveur compatible OpenAI)
                    self._fusionner("local", enregistre)
            except (ValueError, OSError) as erreur:
                print(f"⚠ {self.fichier.name} ignoré : {erreur}")

        # 1. Ligne de commande
        if fournisseur:
            if fournisseur not in FOURNISSEURS:
                raise SystemExit(f"⚠ Fournisseur d'IA inconnu : {fournisseur} (choix : {', '.join(FOURNISSEURS)})")
            self.actif = fournisseur
        if url is not None and not FOURNISSEURS[self.actif]["url_modifiable"]:
            self.actif = "local"  # une adresse donnée désigne un serveur local ou personnalisé
        self._fusionner(self.actif, {"url": url, "cle": cle, "modele": modele}, vides=True)
        for ident, f in FOURNISSEURS.items():
            if f["url_modifiable"] and (self.reglages[ident]["url"] or ident == "local"):
                self.reglages[ident]["url"] = normaliser_url(self.reglages[ident]["url"], f["url"] or URL_PAR_DEFAUT)

    def _fusionner(self, ident: str, valeurs: dict, vides: bool = False) -> None:
        for champ in ("url", "cle", "modele"):
            v = valeurs.get(champ)
            if isinstance(v, str) and (v or vides):
                self.reglages[ident][champ] = v.strip()

    # -- réglages du fournisseur actif -----------------------------------------

    @property
    def fournisseur(self) -> dict:
        return FOURNISSEURS[self.actif]

    def par_relais(self, ident: str | None = None) -> bool:
        return bool(self.relais) and self.via_relais and (ident or self.actif) in RELAYABLES

    def cle_serveur(self) -> list[str]:
        """Fournisseurs pour lesquels le relais a sa propre clé (demandé une fois)."""
        if self._cle_serveur is None:
            self._cle_serveur = []
            if self.relais:
                try:
                    requete = urllib.request.Request(f"{self.relais}/etat", headers=self._entetes_relais())
                    with reseau.ouvrir(requete, timeout=5) as reponse:
                        self._cle_serveur = list(json.load(reponse).get("cleServeur") or [])
                except Exception:  # relais injoignable : la clé de l'utilisateur reste nécessaire
                    self._cle_serveur = None
                    return []
        return self._cle_serveur

    def _entetes_relais(self) -> dict:
        # Le relais n'accepte que le site en ligne et l'application locale (127.0.0.1).
        return {"Origin": "http://127.0.0.1", "User-Agent": "reglement-badminton"}

    def cle_requise(self, ident: str | None = None) -> bool:
        ident = ident or self.actif
        return FOURNISSEURS[ident]["cle_requise"] and not (self.par_relais(ident) and ident in self.cle_serveur())

    @property
    def url(self) -> str:
        f = self.fournisseur
        if self.par_relais():
            return f"{self.relais}/ia/{self.actif}"
        return self.reglages[self.actif]["url"] if f["url_modifiable"] else f["url"]

    @property
    def cle(self) -> str:
        return self.reglages[self.actif]["cle"]

    @property
    def modele(self) -> str:
        return self.reglages[self.actif]["modele"]

    def publique(self) -> dict:
        """Réglages renvoyés à l'interface (les clés ne sont jamais renvoyées)."""
        fournisseurs = []
        for ident, f in FOURNISSEURS.items():
            r = self.reglages[ident]
            fournisseurs.append({
                "id": ident, "nom": f["nom"], "url": r["url"] if f["url_modifiable"] else f["url"],
                "url_modifiable": f["url_modifiable"], "cle_requise": self.cle_requise(ident), "cle_definie": bool(r["cle"]),
                "par_relais": self.par_relais(ident), "cle_relais": self.par_relais(ident) and ident in self.cle_serveur(),
                "modele": r["modele"], "lien_cle": f.get("lien_cle", ""), "aide": f.get("aide", ""),
                "confidentialite": f.get("confidentialite", ""),
            })
        return {"actif": self.actif, "nom": self.fournisseur["nom"], "url": self.url, "cle_definie": bool(self.cle),
                "modele": self.modele, "fournisseurs": fournisseurs, "stockage": str(self.fichier),
                "relais": {"disponible": bool(self.relais), "actif": self.par_relais(), "viaRelais": self.via_relais,
                           "relayables": list(RELAYABLES), "cleServeur": self.cle_serveur() if self.relais else []}}

    def modifier(self, url: str | None = None, cle: str | None = None, modele: str | None = None,
                 fournisseur: str | None = None, via_relais: bool | None = None) -> None:
        with self._verrou:
            if via_relais is not None:
                self.via_relais = bool(via_relais)
            if fournisseur is not None:
                if fournisseur not in FOURNISSEURS:
                    raise ValueError(f"fournisseur inconnu : {fournisseur}")
                self.actif = fournisseur
            r = self.reglages[self.actif]
            if url is not None and self.fournisseur["url_modifiable"]:
                r["url"] = normaliser_url(url, self.fournisseur["url"] or URL_PAR_DEFAUT)
            if cle is not None:
                r["cle"] = re.sub(r"[\s\u200b-\u200f\u2060\ufeff]", "", cle)  # espaces et caractères invisibles collés
            if modele is not None:
                r["modele"] = modele.strip()
            self._modeles.pop(self.actif, None)
            self.fichier.parent.mkdir(parents=True, exist_ok=True)
            self.fichier.write_text(json.dumps({"actif": self.actif, "via_relais": self.via_relais, "fournisseurs": self.reglages},
                                               ensure_ascii=False, indent=1), encoding="utf-8")

    # -- appels HTTP -----------------------------------------------------------

    def _requete(self, chemin: str, corps: dict | None = None, delai: float = 5) -> dict:
        if not self.url:
            raise RuntimeError("aucune adresse de serveur indiquée")
        if self.cle_requise() and not self.cle:
            raise RuntimeError(f"clé d'API {self.fournisseur['nom']} manquante (bouton « Réglages IA »)")
        entetes = {"Content-Type": "application/json", "User-Agent": "reglement-badminton"}
        if self.par_relais():
            entetes.update(self._entetes_relais())
        if self.cle:
            entetes["Authorization"] = f"Bearer {self.cle}"
        donnees = json.dumps(corps).encode() if corps is not None else None
        requete = urllib.request.Request(self.url + chemin, data=donnees, headers=entetes)
        try:
            with reseau.ouvrir(requete, timeout=delai) as reponse:
                return json.load(reponse)
        except urllib.error.HTTPError as erreur:
            raise ErreurHTTP(erreur.code, message_erreur(erreur.code, erreur.read().decode(errors="replace"),
                                                         self.url + chemin, self.fournisseur)) from None
        except urllib.error.URLError as erreur:
            if self.par_relais():
                raise RuntimeError(f"relais en ligne injoignable ({self.relais}) : {erreur.reason}. Votre réseau (proxy "
                                   "d'entreprise) le bloque peut-être ; décochez « passer par le relais » pour un appel direct.") from None
            raise RuntimeError(f"serveur injoignable ({self.url}) : {erreur.reason}") from None

    def modeles(self, delai: float = 2) -> list[str]:
        """Liste des modèles du fournisseur actif (liste vide s'il ne répond pas)."""
        try:
            return self.tester(delai)
        except Exception:
            return []

    def tester(self, delai: float = 8) -> list[str]:
        """Comme ``modeles`` mais lève une erreur explicite si le serveur ne répond pas."""
        liste = filtrer_modeles([m["id"] for m in self._requete("/models", delai=delai).get("data", [])])
        self._modeles[self.actif] = liste
        return liste

    def modele_effectif(self) -> str:
        if self.modele:
            return self.modele
        liste = self._modeles.get(self.actif) or self.tester()
        choix = modele_prefere(self.actif, liste)
        if not choix:
            raise RuntimeError("aucun modèle disponible sur le serveur")
        return choix

    def _discuter(self, consigne: str, message: str, modele: str | None = None, delai: float = 300) -> str:
        corps = {
            "model": modele or self.modele_effectif(),
            "temperature": 0.1,
            "stream": False,
            "messages": [{"role": "system", "content": consigne}, {"role": "user", "content": message}],
        }
        parametres = self.fournisseur.get("parametres") or {}
        try:
            reponse = self._requete("/chat/completions", {**corps, **parametres}, delai=delai)
        except ErreurHTTP as erreur:
            if not parametres or erreur.code != 400:
                raise
            reponse = self._requete("/chat/completions", corps, delai=delai)  # modèle sans ces options
        return (reponse["choices"][0]["message"].get("content") or "").strip()

    def rechercher_mots_cles(self, question: str, modele: str | None = None) -> str:
        """Reformule la question en mots-clés du vocabulaire des règlements."""
        return nettoyer_mots_cles(self._discuter(CONFIG["consigne_recherche"], question, modele, delai=60))

    def proposer_echeancier(self, message: str, modele: str | None = None) -> str:
        """Proposition d'échéancier (JSON) à partir de la compétition et de sa vérification."""
        return self._discuter(CONFIG["consigne_echeancier"], message, modele, delai=180)

    def rediger_reponse(self, question: str, passages: list[dict], modele: str | None = None) -> str:
        return self._discuter(CONFIG["consigne_reponse"], formater_extraits(question, passages), modele)


class ErreurHTTP(RuntimeError):
    def __init__(self, code: int, message: str):
        super().__init__(message)
        self.code = code
