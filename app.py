"""Assistant « Règlement des compétitions de badminton » — point d'entrée.

    python app.py              # lance l'application et ouvre le navigateur
    python app.py --port 9000  # autre port
    python app.py --sans-navigateur

Au tout premier lancement, les textes officiels sont téléchargés depuis le
site de la FFBaD (une seule fois). Ensuite, tout fonctionne hors ligne.
"""

import argparse
import threading
import webbrowser

from reglement_badminton.serveur import demarrer
from reglement_badminton.telechargement import FICHIER_CORPUS, construire_corpus


def main() -> None:
    parseur = argparse.ArgumentParser(description="Assistant local du règlement des compétitions de badminton")
    parseur.add_argument("--port", type=int, default=8765)
    parseur.add_argument("--sans-navigateur", action="store_true", help="ne pas ouvrir le navigateur")
    arguments = parseur.parse_args()

    if not FICHIER_CORPUS.exists():
        print("Premier lancement : téléchargement des textes officiels (une seule fois)…\n")
        construire_corpus()
        print()

    serveur = demarrer(port=arguments.port)
    adresse = f"http://127.0.0.1:{serveur.server_address[1]}/"
    print(f"Application disponible sur {adresse}")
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
