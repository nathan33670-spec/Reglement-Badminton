"""Tests de la connexion au serveur d'IA (API compatible OpenAI), avec un faux serveur."""

import json
import os
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from reglement_badminton.ia_locale import URL_PAR_DEFAUT, ConfigIA, normaliser_url


class FauxServeurOpenAI(BaseHTTPRequestHandler):
    """Imite les routes /v1/models et /v1/chat/completions d'Ollama."""

    recu: list = []

    def log_message(self, *args):
        pass

    def _json(self, donnees, statut=200):
        corps = json.dumps(donnees).encode()
        self.send_response(statut)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(corps)))
        self.end_headers()
        self.wfile.write(corps)

    def _autorise(self):
        return self.headers.get("Authorization") == "Bearer secret"

    def do_GET(self):
        if self.path != "/v1/models":
            return self._json({"error": "not found"}, 404)
        if not self._autorise():
            return self._json({"error": "unauthorized"}, 401)
        self._json({"object": "list", "data": [{"id": "mistral:latest"}, {"id": "llama3.2:3b"}]})

    def do_POST(self):
        demande = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        FauxServeurOpenAI.recu.append(demande)
        self._json({"choices": [{"message": {"role": "assistant", "content": " Le filet mesure 1,524 m [1]. "}}]})


class TestUrl(unittest.TestCase):
    def test_formes_acceptees(self):
        self.assertEqual(normaliser_url("192.168.1.20:11434"), "http://192.168.1.20:11434/v1")
        self.assertEqual(normaliser_url("http://docker:11434/"), "http://docker:11434/v1")
        self.assertEqual(normaliser_url("https://ia.exemple/api/v1"), "https://ia.exemple/api/v1")
        self.assertEqual(normaliser_url(""), URL_PAR_DEFAUT)

    def test_url_invalide(self):
        with self.assertRaises(ValueError):
            normaliser_url("ftp://hote")


class TestConfig(unittest.TestCase):
    def setUp(self):
        self.dossier = tempfile.TemporaryDirectory()
        self.fichier = Path(self.dossier.name) / "config_ia.json"

    def tearDown(self):
        self.dossier.cleanup()

    def test_priorites(self):
        env = {"REGLEMENT_IA_URL": "http://env:11434", "REGLEMENT_IA_MODELE": "env-modele"}
        with mock.patch.dict(os.environ, env):
            self.assertEqual(ConfigIA(fichier=self.fichier).url, "http://env:11434/v1")
            self.fichier.write_text(json.dumps({"url": "http://fichier:11434/v1", "cle": "", "modele": ""}))
            config = ConfigIA(fichier=self.fichier)
            self.assertEqual(config.url, "http://fichier:11434/v1")  # fichier > environnement
            self.assertEqual(config.modele, "env-modele")  # valeur vide du fichier ignorée
            self.assertEqual(ConfigIA(url="http://cli:1/v1", fichier=self.fichier).url, "http://cli:1/v1")  # CLI > tout

    def test_cle_jamais_exposee(self):
        config = ConfigIA(url="http://x:1", cle="secret", fichier=self.fichier)
        self.assertNotIn("secret", json.dumps(config.publique()))
        config.modifier(modele="mistral")
        self.assertEqual(json.loads(self.fichier.read_text())["modele"], "mistral")


class TestServeurDistant(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.serveur = ThreadingHTTPServer(("127.0.0.1", 0), FauxServeurOpenAI)
        threading.Thread(target=cls.serveur.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.serveur.server_address[1]}"

    @classmethod
    def tearDownClass(cls):
        cls.serveur.shutdown()

    def config(self, **kw):
        dossier = tempfile.mkdtemp()
        return ConfigIA(fichier=Path(dossier) / "c.json", **kw)

    def test_modeles_et_reponse(self):
        config = self.config(url=self.url, cle="secret", modele="mistral:latest")
        self.assertEqual(config.tester(), ["llama3.2:3b", "mistral:latest"])
        passages = [{"doc_titre": "Règles", "titres": ["1. LE TERRAIN"], "page": 3, "texte": "1.7. Le filet…"}]
        self.assertEqual(config.rediger_reponse("Hauteur du filet ?", passages), "Le filet mesure 1,524 m [1].")
        demande = FauxServeurOpenAI.recu[-1]
        self.assertEqual(demande["model"], "mistral:latest")
        self.assertIn("[1] Règles — 1. LE TERRAIN (page 3)", demande["messages"][1]["content"])

    def test_cle_refusee(self):
        config = self.config(url=self.url, cle="mauvaise")
        with self.assertRaisesRegex(RuntimeError, "HTTP 401"):
            config.tester()
        self.assertEqual(config.modeles(), [])

    def test_serveur_injoignable(self):
        with self.assertRaisesRegex(RuntimeError, "injoignable"):
            self.config(url="http://127.0.0.1:9").tester(delai=1)


if __name__ == "__main__":
    unittest.main()
