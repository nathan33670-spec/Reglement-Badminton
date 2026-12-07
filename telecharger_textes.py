"""Télécharge (une seule fois) les textes officiels FFBaD et en extrait le texte.

Usage :
    python telecharger_textes.py              # saison par défaut
    python telecharger_textes.py --saison 2027-2028 --forcer
    python telecharger_textes.py --ca certificat-entreprise.pem   # proxy d'entreprise
    python telecharger_textes.py --data reglements --forcer       # met à jour le dossier reglements/ du dépôt
"""

import argparse

from reglement_badminton import chemins, reseau
from reglement_badminton.sources import SAISON_PAR_DEFAUT
from reglement_badminton.telechargement import construire_corpus

if __name__ == "__main__":
    parseur = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parseur.add_argument("--saison", default=SAISON_PAR_DEFAUT, help="saison du Guide du Badminton (ex. 2026-2027)")
    parseur.add_argument("--forcer", action="store_true", help="retélécharger les PDF déjà présents")
    parseur.add_argument("--data", help="dossier de données (env. REGLEMENT_DATA)")
    parseur.add_argument("--ca", help="fichier de certificats (PEM) du proxy d'entreprise (env. REGLEMENT_CA_BUNDLE)")
    arguments = parseur.parse_args()
    reseau.definir_fichier_ca(arguments.ca)
    # Un dossier passé ici (ex. « reglements » du dépôt) ne remplace pas celui de l'application.
    chemins.choisir(arguments.data, memoriser=False)
    construire_corpus(arguments.saison, arguments.forcer)
