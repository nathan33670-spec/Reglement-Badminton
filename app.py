"""Assistant « Règlement des compétitions de badminton » — point d'entrée.

    python app.py                       # lance l'application et ouvre le navigateur
    python app.py --port 9000           # autre port
    python app.py --sans-navigateur
    python app.py --data ~/BadData      # dossier de données choisi
    python app.py --changer-dossier     # redemander l'emplacement des données
    python app.py --ia-url http://192.168.1.20:11434   # Ollama dans un Docker distant
    python app.py --ia-fournisseur gemini --ia-cle VOTRE_CLE   # Google Gemini

Au tout premier lancement, les textes officiels sont téléchargés depuis le
site de la FFBaD (une seule fois). Ensuite, tout fonctionne hors ligne.
"""

import argparse
import json
import shutil
import sys
import threading
import webbrowser

from reglement_badminton import chemins, reseau
from reglement_badminton.ia import FOURNISSEURS, ConfigIA
from reglement_badminton.serveur import demarrer
from reglement_badminton.telechargement import construire_corpus
from reglement_badminton.version import VERSION


def corpus_valide() -> bool:
    """Vrai si les textes ont déjà été téléchargés (corpus non vide et lisible)."""
    try:
        return bool(json.loads(chemins.fichier_corpus().read_text(encoding="utf-8"))["documents"])
    except (OSError, ValueError, KeyError):
        return False


def _migrer_ancienne_config() -> None:
    """Version source : config_ia.json était autrefois à la racine du projet."""
    ancienne = chemins.dossier_programme() / "config_ia.json"
    if not chemins.EST_PORTABLE and ancienne.exists() and not chemins.fichier_config_ia().exists():
        shutil.move(str(ancienne), chemins.fichier_config_ia())


def main() -> None:
    parseur = argparse.ArgumentParser(description="Assistant local du règlement des compétitions de badminton")
    parseur.add_argument("--version", action="version", version=f"Règlement Badminton {VERSION}")
    parseur.add_argument("--port", type=int, default=8765)
    parseur.add_argument("--sans-navigateur", action="store_true", help="ne pas ouvrir le navigateur")
    parseur.add_argument("--ca", help="fichier de certificats (PEM) du proxy d'entreprise (env. REGLEMENT_CA_BUNDLE)")
    donnees = parseur.add_argument_group("dossier de données")
    donnees.add_argument("--data", help="dossier de données à utiliser (mémorisé ; env. REGLEMENT_DATA)")
    donnees.add_argument("--changer-dossier", action="store_true", help="redemander où placer le dossier de données")
    ia = parseur.add_argument_group("IA (Ollama local ou distant, Gemini, OpenAI, Mistral, autre compatible OpenAI)")
    ia.add_argument("--ia-fournisseur", choices=list(FOURNISSEURS), help="fournisseur d'IA (env. REGLEMENT_IA_FOURNISSEUR)")
    ia.add_argument("--ia-url", help="adresse du serveur, ex. http://192.168.1.20:11434/v1 (env. REGLEMENT_IA_URL)")
    ia.add_argument("--ia-cle", help="clé d'API (env. REGLEMENT_IA_CLE ; pour Gemini : GEMINI_API_KEY)")
    ia.add_argument("--ia-modele", help="modèle utilisé par défaut, ex. mistral (env. REGLEMENT_IA_MODELE)")
    arguments = parseur.parse_args()

    print(f"Assistant juge-arbitre — règlements badminton FFBaD — version {VERSION}\n")
    reseau.definir_fichier_ca(arguments.ca)
    dossier = chemins.choisir(arguments.data, arguments.changer_dossier)
    print(f"Dossier de données : {dossier}\n")
    _migrer_ancienne_config()
    if not corpus_valide():
        print("Premier lancement : téléchargement des textes officiels (une seule fois)…\n")
        construire_corpus()
        print()

    config_ia = ConfigIA(arguments.ia_url, arguments.ia_cle, arguments.ia_modele, fournisseur=arguments.ia_fournisseur)
    serveur = demarrer(port=arguments.port, config_ia=config_ia)
    adresse = f"http://127.0.0.1:{serveur.server_address[1]}/"
    print(f"Application disponible sur {adresse}")
    if config_ia.fournisseur.get("cle_requise") and not config_ia.cle:
        etat_ia = "clé d'API à saisir (optionnel, bouton « Réglages IA »)"
    else:
        modeles = config_ia.modeles()
        etat_ia = f"{len(modeles)} modèle(s) disponible(s)" if modeles else "non disponible (optionnel, bouton « Réglages IA »)"
    print(f"IA : {config_ia.fournisseur['nom']} ({config_ia.url}) — {etat_ia}")
    print("Fermez cette fenêtre ou appuyez sur Ctrl+C pour quitter.")
    if not arguments.sans_navigateur:
        threading.Timer(0.8, webbrowser.open, args=(adresse,)).start()
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nAu revoir !")
    finally:
        serveur.server_close()


def lancer() -> None:
    """Dans la version portable, garde la fenêtre ouverte pour lire une erreur."""
    for flux in (sys.stdout, sys.stderr):
        # Affichage immédiat, et pas de plantage sur une console Windows limitée (cp1252…).
        if flux and hasattr(flux, "reconfigure"):
            flux.reconfigure(line_buffering=True, errors="replace")
    try:
        main()
    except SystemExit as fin:
        if fin.code not in (0, None) and chemins.EST_PORTABLE:
            if isinstance(fin.code, str):
                print(fin.code, file=sys.stderr)
            _attendre()
            raise SystemExit(1) from None
        raise
    except Exception:
        if not chemins.EST_PORTABLE:
            raise
        import traceback

        traceback.print_exc()
        _attendre()
        sys.exit(1)


def _attendre() -> None:
    if sys.stdin and sys.stdin.isatty():
        try:
            input("\nAppuyez sur Entrée pour fermer cette fenêtre…")
        except EOFError:
            pass


if __name__ == "__main__":
    lancer()
