"""Écrit les réglages publics de l'application dans ``statique/config.js``.

    python outils/configurer.py [URL_DU_RELAIS]   # défaut : variable URL_RELAIS

Utilisé par GitHub Actions avant de fabriquer l'exécutable ou le site, pour
indiquer l'adresse du relais en ligne (dossier ``relais/``) : suggestions
anonymes et appels à l'IA sans passer par le réseau de l'utilisateur. Sans
adresse, le bouton « Suggérer une amélioration » ouvre un ticket GitHub
prérempli et l'IA est appelée directement.
"""

from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
CONFIG = RACINE / "reglement_badminton" / "statique" / "config.js"
DEPOT = "nathan33670-spec/Reglement-Badminton"


def verifier_url(url: str) -> str:
    url = url.strip()
    if url and not re.fullmatch(r"https://[A-Za-z0-9.-]+(?::\d+)?(?:/[\w./~%-]*)?", url):
        raise SystemExit(f"adresse de relais invalide (https://… attendu) : {url!r}")
    return url


def ecrire_config(fichier: Path, relais: str, depot: str = DEPOT) -> None:
    texte = fichier.read_text(encoding="utf-8")
    texte, n = re.subn(r'relais: ".*?",', f"relais: {json.dumps(verifier_url(relais).rstrip('/'))},", texte)
    if n != 1:
        raise SystemExit(f"{fichier} : ligne relais introuvable")
    texte = re.sub(r'depot: ".*?",', f"depot: {json.dumps(depot)},", texte)
    fichier.write_text(texte, encoding="utf-8")


def depuis_environnement() -> tuple[str, str]:
    relais = os.environ.get("URL_RELAIS") or os.environ.get("URL_RELAIS_SUGGESTIONS", "")
    return relais, os.environ.get("GITHUB_REPOSITORY", DEPOT)


if __name__ == "__main__":
    relais, depot = depuis_environnement()
    if len(sys.argv) > 1:
        relais = sys.argv[1]
    ecrire_config(CONFIG, relais, depot)
    print(f"config.js : relais = {verifier_url(relais) or '(aucun : ticket GitHub prérempli)'}")
