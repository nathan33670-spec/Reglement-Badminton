"""Réponse rédigée par un modèle de langage (optionnel).

L'application parle l'API compatible OpenAI (``/v1/models`` et
``/v1/chat/completions``). Cela fonctionne avec :

- Ollama installé sur cet ordinateur (réglage par défaut :
  ``http://127.0.0.1:11434/v1``) ;
- Ollama dans un conteneur Docker, sur cette machine ou sur une autre
  (ex. ``http://192.168.1.20:11434/v1``) ;
- tout autre serveur compatible OpenAI (LM Studio, vLLM, LocalAI…).

Le réglage se fait, du plus prioritaire au moins prioritaire :
1. en ligne de commande : ``--ia-url``, ``--ia-cle``, ``--ia-modele`` ;
2. dans l'application (bouton « Réglages IA »), enregistré dans ``config_ia.json`` (dossier de données) ;
3. par variables d'environnement : ``REGLEMENT_IA_URL``, ``REGLEMENT_IA_CLE``,
   ``REGLEMENT_IA_MODELE``.

Sans serveur joignable, l'application fonctionne normalement (sans réponse
rédigée).
"""

from __future__ import annotations

import json
import os
import threading
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from . import chemins, reseau

URL_PAR_DEFAUT = "http://127.0.0.1:11434/v1"

CONSIGNE = (
    "Tu es un assistant expert du règlement des compétitions de badminton de la "
    "Fédération Française de Badminton (FFBaD). Réponds en français, de façon concise et précise, "
    "UNIQUEMENT à partir des extraits fournis. Cite tes sources entre crochets avec leur numéro, "
    "par exemple [2]. Si les extraits ne permettent pas de répondre, dis-le clairement et "
    "n'invente rien."
)


def normaliser_url(url: str) -> str:
    """Accepte « 192.168.1.20:11434 », « http://hote:11434 » ou « http://hote:11434/v1 »."""
    url = (url or "").strip().rstrip("/")
    if not url:
        return URL_PAR_DEFAUT
    if "://" not in url:
        url = "http://" + url
    morceaux = urllib.parse.urlsplit(url)
    if morceaux.scheme not in ("http", "https") or not morceaux.hostname:
        raise ValueError(f"adresse invalide : {url}")
    if not morceaux.path:  # Ollama expose l'API OpenAI sous /v1
        url += "/v1"
    return url


class ConfigIA:
    """Réglages de connexion au serveur de modèles (partagés par le serveur web)."""

    def __init__(self, url: str | None = None, cle: str | None = None, modele: str | None = None,
                 fichier: Path | None = None):
        fichier = fichier or chemins.fichier_config_ia()
        self.fichier = fichier
        self._verrou = threading.Lock()
        reglages = {
            "url": os.environ.get("REGLEMENT_IA_URL", ""),
            "cle": os.environ.get("REGLEMENT_IA_CLE", ""),
            "modele": os.environ.get("REGLEMENT_IA_MODELE", ""),
        }
        if fichier.exists():
            try:
                enregistre = json.loads(fichier.read_text(encoding="utf-8"))
                reglages.update({k: v for k, v in enregistre.items() if k in reglages and isinstance(v, str) and v})
            except (ValueError, OSError) as erreur:
                print(f"⚠ {fichier.name} ignoré : {erreur}")
        reglages.update({k: v for k, v in {"url": url, "cle": cle, "modele": modele}.items() if v is not None})
        self.url = normaliser_url(reglages["url"])
        self.cle = reglages["cle"]
        self.modele = reglages["modele"]

    def publique(self) -> dict:
        """Réglages renvoyés à l'interface (la clé n'est jamais renvoyée)."""
        return {"url": self.url, "cle_definie": bool(self.cle), "modele": self.modele}

    def modifier(self, url: str | None = None, cle: str | None = None, modele: str | None = None) -> None:
        with self._verrou:
            if url is not None:
                self.url = normaliser_url(url)
            if cle is not None:
                self.cle = cle.strip()
            if modele is not None:
                self.modele = modele.strip()
            self.fichier.write_text(
                json.dumps({"url": self.url, "cle": self.cle, "modele": self.modele}, ensure_ascii=False, indent=1),
                encoding="utf-8",
            )

    # -- appels HTTP -----------------------------------------------------------

    def _requete(self, chemin: str, corps: dict | None = None, delai: float = 5) -> dict:
        entetes = {"Content-Type": "application/json"}
        if self.cle:
            entetes["Authorization"] = f"Bearer {self.cle}"
        donnees = json.dumps(corps).encode() if corps is not None else None
        requete = urllib.request.Request(self.url + chemin, data=donnees, headers=entetes)
        try:
            with reseau.ouvrir(requete, timeout=delai) as reponse:
                return json.load(reponse)
        except urllib.error.HTTPError as erreur:
            detail = erreur.read().decode(errors="replace")[:300]
            raise RuntimeError(f"HTTP {erreur.code} sur {self.url}{chemin} : {detail}") from None
        except urllib.error.URLError as erreur:
            raise RuntimeError(f"serveur injoignable ({self.url}) : {erreur.reason}") from None

    def modeles(self, delai: float = 2) -> list[str]:
        """Liste des modèles du serveur (liste vide s'il ne répond pas)."""
        try:
            return self.tester(delai)
        except Exception:
            return []

    def tester(self, delai: float = 5) -> list[str]:
        """Comme ``modeles`` mais lève une erreur explicite si le serveur ne répond pas."""
        return sorted(m["id"] for m in self._requete("/models", delai=delai).get("data", []))

    def rediger_reponse(self, question: str, passages: list[dict], modele: str | None = None) -> str:
        modele = modele or self.modele
        if not modele:
            raise RuntimeError("aucun modèle choisi")
        extraits = []
        for i, p in enumerate(passages, 1):
            article = f" — {p['titres'][-1]}" if p["titres"] else ""
            extraits.append(f"[{i}] {p['doc_titre']}{article} (page {p['page']})\n{p['texte']}")
        message = "Extraits du règlement :\n\n" + "\n\n".join(extraits) + f"\n\nQuestion : {question}"
        reponse = self._requete(
            "/chat/completions",
            {
                "model": modele,
                "temperature": 0.1,
                "stream": False,
                "messages": [{"role": "system", "content": CONSIGNE}, {"role": "user", "content": message}],
            },
            delai=600,
        )
        return reponse["choices"][0]["message"]["content"].strip()
