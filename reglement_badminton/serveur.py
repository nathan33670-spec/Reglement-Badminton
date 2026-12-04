"""Petit serveur web local (bibliothèque standard uniquement).

Il n'écoute que sur 127.0.0.1 : l'application n'est accessible que depuis
cet ordinateur.
"""

from __future__ import annotations

import json
import mimetypes
import urllib.parse
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import ia_locale
from .moteur import Moteur
from .telechargement import DOSSIER_PDF, FICHIER_CORPUS

DOSSIER_STATIQUE = Path(__file__).resolve().parent / "statique"


class Application:
    def __init__(self, fichier_corpus: Path = FICHIER_CORPUS):
        self.fichier_corpus = fichier_corpus
        self.corpus_brut = fichier_corpus.read_bytes()
        self.moteur = Moteur.depuis_fichier(fichier_corpus)

    def infos(self) -> dict:
        corpus = self.moteur.corpus
        return {
            "saison": corpus["saison"],
            "source": corpus["source"],
            "nombre_passages": len(self.moteur.passages),
            "documents": [
                {
                    "id": d["id"],
                    "titre": d["titre"],
                    "categorie": d["categorie"],
                    "pages": len(d["pages"]),
                    "url": d["url"],
                    "fichier": d["fichier"],
                    "pdf_local": (DOSSIER_PDF / d["fichier"]).exists(),
                }
                for d in corpus["documents"]
            ],
            "modeles_ia": ia_locale.modeles_disponibles(),
        }


def creer_gestionnaire(app: Application):
    class Gestionnaire(BaseHTTPRequestHandler):
        server_version = "ReglementBadminton/1.0"

        def log_message(self, *args):  # console silencieuse
            pass

        # -- réponses ----------------------------------------------------------

        def _envoyer(self, corps: bytes, type_contenu: str, statut: int = 200) -> None:
            self.send_response(statut)
            self.send_header("Content-Type", type_contenu)
            self.send_header("Content-Length", str(len(corps)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(corps)

        def _json(self, donnees, statut: int = 200) -> None:
            self._envoyer(json.dumps(donnees, ensure_ascii=False).encode(), "application/json; charset=utf-8", statut)

        def _fichier(self, dossier: Path, nom: str) -> None:
            chemin = (dossier / nom).resolve()
            if dossier.resolve() not in chemin.parents or not chemin.is_file():
                self._json({"erreur": "introuvable"}, HTTPStatus.NOT_FOUND)
                return
            type_contenu = mimetypes.guess_type(chemin.name)[0] or "application/octet-stream"
            if type_contenu.startswith("text/") or type_contenu.endswith("javascript"):
                type_contenu += "; charset=utf-8"
            self._envoyer(chemin.read_bytes(), type_contenu)

        # -- routes ------------------------------------------------------------

        def do_GET(self):
            url = urllib.parse.urlsplit(self.path)
            params = urllib.parse.parse_qs(url.query)
            chemin = urllib.parse.unquote(url.path)
            if chemin == "/":
                self._fichier(DOSSIER_STATIQUE, "index.html")
            elif chemin.startswith("/statique/"):
                self._fichier(DOSSIER_STATIQUE, chemin.removeprefix("/statique/"))
            elif chemin.startswith("/pdf/"):
                self._fichier(DOSSIER_PDF, chemin.removeprefix("/pdf/"))
            elif chemin == "/api/infos":
                self._json(app.infos())
            elif chemin == "/api/corpus":
                self._envoyer(app.corpus_brut, "application/json; charset=utf-8")
            elif chemin == "/api/question":
                question = (params.get("q") or [""])[0].strip()
                documents = set(filter(None, (params.get("docs") or [""])[0].split(","))) or None
                nombre = min(int((params.get("n") or ["6"])[0]), 20)
                if not question:
                    self._json({"erreur": "question vide"}, HTTPStatus.BAD_REQUEST)
                    return
                self._json(app.moteur.interroger(question, nombre, documents))
            else:
                self._json({"erreur": "introuvable"}, HTTPStatus.NOT_FOUND)

        def do_POST(self):
            if urllib.parse.urlsplit(self.path).path != "/api/ia":
                self._json({"erreur": "introuvable"}, HTTPStatus.NOT_FOUND)
                return
            longueur = int(self.headers.get("Content-Length") or 0)
            try:
                demande = json.loads(self.rfile.read(longueur) or b"{}")
                question = demande["question"].strip()
                resultat = app.moteur.interroger(question, 6, set(demande.get("docs") or []) or None)
                texte = ia_locale.rediger_reponse(question, resultat["passages"], demande["modele"])
                self._json({"reponse": texte, "passages": resultat["passages"]})
            except Exception as erreur:
                self._json({"erreur": f"Le modèle local n'a pas pu répondre : {erreur}"}, HTTPStatus.BAD_GATEWAY)

    return Gestionnaire


def demarrer(hote: str = "127.0.0.1", port: int = 8765) -> ThreadingHTTPServer:
    app = Application()
    gestionnaire = creer_gestionnaire(app)
    for essai in range(20):  # si le port est pris, on essaie le suivant
        try:
            return ThreadingHTTPServer((hote, port + essai), gestionnaire)
        except OSError:
            continue
    raise OSError("aucun port libre trouvé")
