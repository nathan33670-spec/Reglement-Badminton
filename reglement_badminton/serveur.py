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

from .ia import ConfigIA, modele_prefere
from .version import VERSION
from .moteur import FICHIER_SYNONYMES, Moteur, charger_synonymes
from . import chemins

DOSSIER_STATIQUE = Path(__file__).resolve().parent / "statique"


class Application:
    def __init__(self, fichier_corpus: Path | None = None, config_ia: ConfigIA | None = None):
        fichier_corpus = fichier_corpus or chemins.fichier_corpus()
        self.fichier_corpus = fichier_corpus
        self.ia = config_ia or ConfigIA()
        self.corpus_brut = fichier_corpus.read_bytes()
        # Synonymes : dictionnaire fourni + synonymes.json facultatif du dossier de données.
        self.fichier_synonymes = fichier_corpus.parent / "synonymes.json"
        self.moteur = Moteur.depuis_fichier(fichier_corpus, charger_synonymes(FICHIER_SYNONYMES, self.fichier_synonymes))

    def infos(self) -> dict:
        corpus = self.moteur.corpus
        return {
            "version": VERSION,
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
                    "pdf_local": (chemins.dossier_pdf() / d["fichier"]).exists(),
                }
                for d in corpus["documents"]
            ],
        }


    def etat_ia(self, tester: bool = False) -> dict:
        etat = self.ia.publique()
        try:
            etat["modeles"] = self.ia.tester() if tester else self.ia.modeles()
        except Exception as erreur:
            etat["modeles"], etat["erreur"] = [], str(erreur)
        etat["modele_suggere"] = etat["modele"] or modele_prefere(self.ia.actif, etat["modeles"])
        return etat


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
                self._fichier(chemins.dossier_pdf(), chemin.removeprefix("/pdf/"))
            elif chemin == "/api/infos":
                self._json(app.infos())
            elif chemin == "/api/ia/echeancier":
                try:
                    message = str(demande["message"])[:60000]
                    texte = app.ia.proposer_echeancier(message, demande.get("modele"))
                    self._json({"reponse": texte, "modele": demande.get("modele") or app.ia.modele_effectif(),
                                "fournisseur": app.ia.fournisseur["nom"]})
                except Exception as erreur:
                    self._json({"erreur": f"L'IA n'a pas pu répondre : {erreur}"}, HTTPStatus.BAD_GATEWAY)
            elif chemin == "/api/ia/config":
                self._json(app.etat_ia())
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
            chemin = urllib.parse.urlsplit(self.path).path
            # Exiger du JSON empêche un autre site ouvert dans le navigateur d'appeler ces routes.
            if not (self.headers.get("Content-Type") or "").startswith("application/json"):
                self._json({"erreur": "Content-Type application/json attendu"}, HTTPStatus.UNSUPPORTED_MEDIA_TYPE)
                return
            longueur = int(self.headers.get("Content-Length") or 0)
            try:
                demande = json.loads(self.rfile.read(longueur) or b"{}")
            except ValueError:
                self._json({"erreur": "JSON invalide"}, HTTPStatus.BAD_REQUEST)
                return
            if chemin == "/api/ia":
                # 1. recherche assistée (mots-clés proposés par l'IA), 2. réponse à partir des extraits.
                try:
                    question = demande["question"].strip()
                    documents = set(demande.get("docs") or []) or None
                    mots_cles, avertissement = "", ""
                    if demande.get("recherche_ia"):
                        try:
                            mots_cles = app.ia.rechercher_mots_cles(question, demande.get("modele"))
                        except Exception as erreur:  # la recherche classique suffit
                            avertissement = f"Recherche assistée indisponible : {erreur}"
                    resultat = app.moteur.interroger(f"{question} {mots_cles}".strip(), 8, documents)
                    texte = app.ia.rediger_reponse(question, resultat["passages"], demande.get("modele"))
                    self._json({"reponse": texte, "passages": resultat["passages"], "mots_cles": mots_cles,
                                "avertissement": avertissement, "modele": demande.get("modele") or app.ia.modele_effectif(),
                                "fournisseur": app.ia.fournisseur["nom"]})
                except Exception as erreur:
                    self._json({"erreur": f"L'IA n'a pas pu répondre : {erreur}"}, HTTPStatus.BAD_GATEWAY)
            elif chemin == "/api/ia/config":
                # Enregistre les réglages (fournisseur, adresse, clé, modèle) puis vérifie la connexion.
                try:
                    app.ia.modifier(demande.get("url"), demande.get("cle"), demande.get("modele"), demande.get("fournisseur"),
                                    demande.get("viaRelais"))
                except ValueError as erreur:
                    self._json({"erreur": str(erreur)}, HTTPStatus.BAD_REQUEST)
                    return
                self._json(app.etat_ia(tester=demande.get("tester", True)))
            else:
                self._json({"erreur": "introuvable"}, HTTPStatus.NOT_FOUND)

    return Gestionnaire


def demarrer(hote: str = "127.0.0.1", port: int = 8765, config_ia: ConfigIA | None = None) -> ThreadingHTTPServer:
    app = Application(config_ia=config_ia)
    gestionnaire = creer_gestionnaire(app)
    for essai in range(20):  # si le port est pris, on essaie le suivant
        try:
            return ThreadingHTTPServer((hote, port + essai), gestionnaire)
        except OSError:
            continue
    raise OSError("aucun port libre trouvé")
