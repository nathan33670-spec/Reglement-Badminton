"""Téléchargement des PDF officiels et extraction de leur texte.

C'est la seule étape qui utilise Internet. Une fois ``donnees/corpus.json``
créé, l'application fonctionne entièrement hors ligne.
"""

from __future__ import annotations

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from . import reseau
from .sources import REGLES_OFFICIELLES, SAISON_PAR_DEFAUT, SOURCES, URL_GDB

RACINE = Path(__file__).resolve().parent.parent
DOSSIER_DONNEES = RACINE / "donnees"
DOSSIER_PDF = DOSSIER_DONNEES / "pdf"
FICHIER_CORPUS = DOSSIER_DONNEES / "corpus.json"

# En-têtes et pieds de page répétés sur chaque page des PDF.
_ENTETES = [
    re.compile(r"^FFBaD / GdB / édition.*$", re.MULTILINE),
    re.compile(r"^Règles officielles du badminton\s*\nMise à jour :.*$", re.MULTILINE),
    re.compile(r"^5 grammes de plumes, des tonnes d'émotion\s*$", re.MULTILINE),
]


def _telecharger(url: str, destination: Path) -> None:
    requete = urllib.request.Request(url, headers={"User-Agent": "reglement-badminton/1.0"})
    for essai in range(4):
        try:
            with reseau.ouvrir(requete, timeout=90) as reponse:
                donnees = reponse.read()
            if not donnees.startswith(b"%PDF"):
                raise ValueError("le fichier reçu n'est pas un PDF (page de connexion du proxy ?)")
            destination.write_bytes(donnees)
            return
        except Exception as erreur:  # réseau capricieux : on réessaie
            if essai == 3 or reseau.est_erreur_certificat(erreur):
                raise
            time.sleep(2 ** essai)


def _nettoyer_page(texte: str) -> str:
    texte = texte.replace("\r\n", "\n").replace("\r", "\n")
    texte = texte.replace(" ", " ").replace("’", "'").replace("￾", "")
    texte = texte.replace("\x02", "").replace("", "•").replace("", "•")
    for motif in _ENTETES:
        texte = motif.sub("", texte)
    texte = re.sub(r"[ \t]+", " ", texte)
    texte = re.sub(r" *\n *", "\n", texte)
    texte = re.sub(r"\.{5,}", " … ", texte)  # pointillés des sommaires
    texte = re.sub(r"\n{3,}", "\n\n", texte)
    return texte.strip()


def extraire_pages(fichier_pdf: Path) -> list[str]:
    """Texte de chaque page (pypdfium2 de préférence, sinon pypdf)."""
    try:
        import pypdfium2

        document = pypdfium2.PdfDocument(str(fichier_pdf))
        try:
            return [_nettoyer_page(page.get_textpage().get_text_range()) for page in document]
        finally:
            document.close()
    except ImportError:
        pass
    try:
        from pypdf import PdfReader
    except ImportError:
        sys.exit(
            "Un module de lecture PDF est nécessaire pour extraire le texte.\n"
            "Installez-le avec :  python -m pip install -r requirements.txt"
        )
    return [_nettoyer_page(page.extract_text() or "") for page in PdfReader(str(fichier_pdf)).pages]


def _a_traiter(saison: str) -> list[dict]:
    categorie, url, titre, fichier = REGLES_OFFICIELLES
    liste = [{"id": "ROB", "categorie": categorie, "titre": titre, "url": url, "fichier": fichier}]
    for categorie, chemin, titre in SOURCES:
        liste.append(
            {
                "id": Path(chemin).name.split("_", 1)[0],  # ex. « GUI03.01A02 »
                "categorie": categorie,
                "titre": titre,
                "url": f"{URL_GDB}/files/{saison}/" + urllib.parse.quote(chemin),
                "fichier": Path(chemin).name,
            }
        )
    return liste


def construire_corpus(saison: str = SAISON_PAR_DEFAUT, forcer: bool = False) -> Path:
    DOSSIER_PDF.mkdir(parents=True, exist_ok=True)
    documents = []
    liste = _a_traiter(saison)
    for i, doc in enumerate(liste, 1):
        fichier = DOSSIER_PDF / doc["fichier"]
        prefixe = f"[{i:2}/{len(liste)}]"
        if forcer or not fichier.exists():
            print(f"{prefixe} Téléchargement : {doc['titre']}", flush=True)
            try:
                _telecharger(doc["url"], fichier)
            except Exception as erreur:
                if reseau.est_erreur_certificat(erreur):
                    # Inutile d'essayer les autres textes : ils échoueraient tous de la même façon.
                    sys.exit(f"\n⚠ Échec de la connexion sécurisée : {erreur}\n"
                             + reseau.AIDE_CERTIFICAT.format(origine=reseau.origine_certificats))
                print(f"        ⚠ échec ({erreur}) : texte ignoré", flush=True)
                continue
        else:
            print(f"{prefixe} Déjà présent : {doc['titre']}", flush=True)
        documents.append({**doc, "pages": extraire_pages(fichier)})
    if not documents:
        sys.exit("\n⚠ Aucun texte n'a pu être téléchargé : vérifiez la connexion Internet puis relancez.")
    corpus = {"saison": saison, "source": URL_GDB, "documents": documents}
    FICHIER_CORPUS.write_text(json.dumps(corpus, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n{len(documents)} textes enregistrés dans {FICHIER_CORPUS}")
    return FICHIER_CORPUS
