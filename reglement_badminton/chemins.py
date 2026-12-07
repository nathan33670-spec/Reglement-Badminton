"""Emplacement du dossier de données (textes téléchargés, PDF, réglages).

Version portable : rien n'est installé. Au premier lancement, l'utilisateur
choisit où créer le dossier de données (par défaut : un dossier « data » à
côté du programme). Ce choix est mémorisé dans ``reglement-badminton.json``,
à côté du programme, ou dans le dossier de configuration de l'utilisateur
si l'emplacement du programme n'est pas modifiable.

Ordre de priorité : option ``--data`` > variable ``REGLEMENT_DATA`` > choix
mémorisé > question au premier lancement (ou valeur par défaut).
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

NOM_MEMO = "reglement-badminton.json"
EST_PORTABLE = getattr(sys, "frozen", False)  # exécutable PyInstaller

_dossier: Path | None = None


def dossier_programme() -> Path:
    """Dossier contenant l'exécutable (version portable) ou le code source."""
    if EST_PORTABLE:
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


def dossier_config_utilisateur() -> Path:
    if sys.platform == "win32":
        base = Path(os.environ.get("APPDATA") or Path.home() / "AppData" / "Roaming")
    elif sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    else:
        base = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
    return base / "ReglementBadminton"


def _modifiable(dossier: Path) -> bool:
    try:
        dossier.mkdir(parents=True, exist_ok=True)
        essai = dossier / ".test-ecriture"
        essai.write_text("ok")
        essai.unlink()
        return True
    except OSError:
        return False


def dossier_par_defaut() -> Path:
    """« data » à côté du programme, sinon un dossier dans le répertoire personnel."""
    if not EST_PORTABLE:
        return dossier_programme() / "donnees"  # compatibilité avec la version source
    prefere = dossier_programme() / "data"
    if _modifiable(dossier_programme()):
        return prefere
    return Path.home() / "ReglementBadminton-data"


def _fichiers_memo() -> list[Path]:
    return [dossier_programme() / NOM_MEMO, dossier_config_utilisateur() / NOM_MEMO]


def lire_choix_memorise() -> Path | None:
    for memo in _fichiers_memo():
        try:
            return Path(json.loads(memo.read_text(encoding="utf-8"))["dossier_donnees"])
        except (OSError, ValueError, KeyError, TypeError):
            continue
    return None


def memoriser_choix(dossier: Path) -> Path | None:
    """Enregistre le choix à côté du programme, sinon dans la configuration utilisateur."""
    contenu = json.dumps({"dossier_donnees": str(dossier)}, ensure_ascii=False, indent=1)
    for memo in _fichiers_memo():
        try:
            memo.parent.mkdir(parents=True, exist_ok=True)
            memo.write_text(contenu, encoding="utf-8")
            return memo
        except OSError:
            continue
    return None


def demander_dossier(defaut: Path) -> Path:
    """Question posée dans la console au premier lancement."""
    print("Où créer le dossier de données (textes officiels, PDF, réglages) ?")
    print(f"Appuyez sur Entrée pour l'emplacement par défaut :\n  {defaut}")
    while True:
        try:
            reponse = input("Dossier : ").strip().strip('"').strip("'")
        except EOFError:
            reponse = ""
        dossier = Path(reponse).expanduser() if reponse else defaut
        if not dossier.is_absolute():
            dossier = (Path.cwd() / dossier).resolve()
        if _modifiable(dossier):
            return dossier
        print(f"⚠ Impossible d'écrire dans {dossier}. Choisissez un autre dossier.")


def choisir(option: str | None = None, redemander: bool = False, memoriser: bool = True) -> Path:
    """Détermine (et crée) le dossier de données, puis le mémorise (sauf ``memoriser=False``)."""
    global _dossier
    choix = Path(option).expanduser() if option else None
    if choix is None and os.environ.get("REGLEMENT_DATA"):
        choix = Path(os.environ["REGLEMENT_DATA"]).expanduser()
    if choix is None and not redemander:
        choix = lire_choix_memorise()
    if choix is None:
        defaut = dossier_par_defaut()
        interactif = EST_PORTABLE or redemander
        choix = demander_dossier(defaut) if interactif and sys.stdin and sys.stdin.isatty() else defaut
    choix = choix.resolve()
    if not _modifiable(choix):
        raise SystemExit(f"⚠ Impossible de créer ou d'écrire dans le dossier de données : {choix}")
    if memoriser and (option or redemander or EST_PORTABLE):
        memoriser_choix(choix)
    _dossier = choix
    return choix


def dossier_donnees() -> Path:
    if _dossier is None:
        return choisir()
    return _dossier


def dossier_pdf() -> Path:
    return dossier_donnees() / "pdf"


def fichier_corpus() -> Path:
    return dossier_donnees() / "corpus.json"


def fichier_config_ia() -> Path:
    return dossier_donnees() / "config_ia.json"
