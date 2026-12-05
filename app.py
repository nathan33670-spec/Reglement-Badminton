"""Assistant « Règlement des compétitions de badminton » — point d'entrée.

    python app.py              # lance l'application et ouvre le navigateur
    python app.py --port 9000  # autre port
    python app.py --sans-navigateur
    python app.py --ia-url http://192.168.1.20:11434   # Ollama dans un Docker distant

Au tout premier lancement, les textes officiels sont téléchargés depuis le
site de la FFBaD (une seule fois). Ensuite, tout fonctionne hors ligne.
"""

import argparse
import json
import threading
import webbrowser

from reglement_badminton import reseau
from reglement_badminton.ia_locale import ConfigIA
from reglement_badminton.serveur import demarrer
from reglement_badminton.telechargement import FICHIER_CORPUS, construire_corpus


def corpus_valide() -> bool:
    """Vrai si les textes ont déjà été téléchargés (corpus non vide et lisible)."""
    try:
        return bool(json.loads(FICHIER_CORPUS.read_text(encoding="utf-8"))["documents"])
    except (OSError, ValueError, KeyError):
        return False


def main() -> None:
    parseur = argparse.ArgumentParser(description="Assistant local du règlement des compétitions de badminton")
    parseur.add_argument("--port", type=int, default=8765)
    parseur.add_argument("--sans-navigateur", action="store_true", help="ne pas ouvrir le navigateur")
    parseur.add_argument("--ca", help="fichier de certificats (PEM) du proxy d'entreprise (env. REGLEMENT_CA_BUNDLE)")
    ia = parseur.add_argument_group("IA (API compatible OpenAI : Ollama local, Docker ou distant)")
    ia.add_argument("--ia-url", help="adresse du serveur, ex. http://192.168.1.20:11434/v1 (env. REGLEMENT_IA_URL)")
    ia.add_argument("--ia-cle", help="clé d'API si le serveur en demande une (env. REGLEMENT_IA_CLE)")
    ia.add_argument("--ia-modele", help="modèle utilisé par défaut, ex. mistral (env. REGLEMENT_IA_MODELE)")
    arguments = parseur.parse_args()

    reseau.definir_fichier_ca(arguments.ca)
    if not corpus_valide():
        print("Premier lancement : téléchargement des textes officiels (une seule fois)…\n")
        construire_corpus()
        print()

    config_ia = ConfigIA(arguments.ia_url, arguments.ia_cle, arguments.ia_modele)
    serveur = demarrer(port=arguments.port, config_ia=config_ia)
    adresse = f"http://127.0.0.1:{serveur.server_address[1]}/"
    print(f"Application disponible sur {adresse}")
    modeles = config_ia.modeles()
    print(f"IA : {config_ia.url} — " + (f"{len(modeles)} modèle(s) disponible(s)" if modeles else "aucun serveur joignable (optionnel)"))
    print("Fermez cette fenêtre ou appuyez sur Ctrl+C pour quitter.")
    if not arguments.sans_navigateur:
        threading.Timer(0.8, webbrowser.open, args=(adresse,)).start()
    try:
        serveur.serve_forever()
    except KeyboardInterrupt:
        print("\nAu revoir !")
    finally:
        serveur.server_close()


if __name__ == "__main__":
    main()
