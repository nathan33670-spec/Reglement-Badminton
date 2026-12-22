"""Tests de la connexion au serveur d'IA (API compatible OpenAI), avec un faux serveur."""

import json
import os
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

from reglement_badminton import ia
from reglement_badminton.ia import FOURNISSEURS, URL_PAR_DEFAUT, ConfigIA, filtrer_modeles, modele_prefere, nettoyer_mots_cles, normaliser_url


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
        self._json({"object": "list", "data": [{"id": "mistral:latest"}, {"id": "llama3.2:3b"}, {"id": "nomic-embed-text"}]})

    def do_POST(self):
        demande = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        FauxServeurOpenAI.recu.append(demande)
        if "reasoning_effort" in demande and FauxServeurOpenAI.refuser_options:
            return self._json({"error": "unknown parameter reasoning_effort"}, 400)
        if "mots-clés" in demande["messages"][0]["content"]:
            contenu = "intervalle, set : durée 60 secondes.\nligne ignorée"
        else:
            contenu = " Le filet mesure 1,524 m [1]. "
        self._json({"choices": [{"message": {"role": "assistant", "content": contenu}}]})

    refuser_options = False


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
        config.modifier(fournisseur="gemini", cle="cle-gemini")
        self.assertNotIn("secret", json.dumps(config.publique()))
        self.assertNotIn("cle-gemini", json.dumps(config.publique()))
        config.modifier(modele="gemini-2.5-flash")
        enregistre = json.loads(self.fichier.read_text())
        self.assertEqual(enregistre["actif"], "gemini")
        self.assertEqual(enregistre["fournisseurs"]["gemini"]["modele"], "gemini-2.5-flash")

    def test_un_reglage_par_fournisseur(self):
        config = ConfigIA(url="http://docker:11434", fichier=self.fichier)
        config.modifier(fournisseur="gemini", cle="cle-gemini")
        self.assertEqual(config.url, "https://generativelanguage.googleapis.com/v1beta/openai")
        config.modifier(fournisseur="local")
        self.assertEqual((config.url, config.cle), ("http://docker:11434/v1", ""))
        relu = ConfigIA(fichier=self.fichier)  # rechargé depuis le fichier
        relu.modifier(fournisseur="gemini")
        self.assertEqual(relu.cle, "cle-gemini")
        with self.assertRaises(ValueError):
            relu.modifier(fournisseur="inconnu")

    def test_ancien_format_et_cle_gemini_par_environnement(self):
        self.fichier.write_text(json.dumps({"url": "http://ancien:11434/v1", "cle": "", "modele": "mistral"}))
        with mock.patch.dict(os.environ, {"GEMINI_API_KEY": "cle-env", "REGLEMENT_IA_FOURNISSEUR": "gemini"}):
            config = ConfigIA(fichier=self.fichier)
        self.assertEqual((config.actif, config.cle), ("gemini", "cle-env"))
        self.assertEqual(config.reglages["local"]["url"], "http://ancien:11434/v1")

    def test_cle_requise_avant_tout_appel(self):
        config = ConfigIA(fournisseur="gemini", fichier=self.fichier)
        with self.assertRaisesRegex(RuntimeError, "clé d'API Google Gemini manquante"):
            config.tester()

    def test_modeles_gemini(self):
        ids = ["models/gemini-2.5-flash", "models/gemini-2.5-flash-lite", "models/gemini-2.5-pro",
               "models/text-embedding-004", "models/imagen-4.0-generate", "models/gemini-2.5-flash-preview-tts"]
        liste = filtrer_modeles(ids)
        self.assertEqual(liste, ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-pro"])
        self.assertEqual(modele_prefere("gemini", liste), "gemini-2.5-flash")
        self.assertEqual(modele_prefere("gemini", ["gemini-3-flash", "gemini-3-pro"]), "gemini-3-flash")

    def test_nettoyer_mots_cles(self):
        self.assertEqual(nettoyer_mots_cles("\n carton, rouge ; faute.\nautre"), "carton rouge faute")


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
        self.assertEqual(config.tester(), ["llama3.2:3b", "mistral:latest"])  # embeddings exclus
        passages = [{"doc_titre": "Règles", "titres": ["1. LE TERRAIN"], "page": 3, "texte": "1.7. Le filet…"}]
        self.assertEqual(config.rediger_reponse("Hauteur du filet ?", passages), "Le filet mesure 1,524 m [1].")
        demande = FauxServeurOpenAI.recu[-1]
        self.assertEqual(demande["model"], "mistral:latest")
        self.assertIn("[1] Règles — 1. LE TERRAIN (page 3)", demande["messages"][1]["content"])
        self.assertIn("juge-arbitre", demande["messages"][0]["content"])

    def test_proposition_echeancier(self):
        config = self.config(url=self.url, cle="secret")
        FauxServeurOpenAI.recu.clear()
        config.proposer_echeancier('{"series": []}', "mistral:latest")
        demande = FauxServeurOpenAI.recu[-1]
        self.assertIn("échéancier", demande["messages"][0]["content"])
        self.assertIn("JSON", demande["messages"][0]["content"])
        self.assertEqual(demande["messages"][1]["content"], '{"series": []}')

    def test_mots_cles_et_modele_par_defaut(self):
        config = self.config(url=self.url, cle="secret")  # aucun modèle choisi
        self.assertEqual(config.rechercher_mots_cles("pause entre deux sets ?"), "intervalle set durée 60 secondes")
        self.assertEqual(FauxServeurOpenAI.recu[-1]["model"], "mistral:latest")  # préféré pour « local »

    def test_gemini_options_puis_repli_si_refusees(self):
        gemini = {**ia.FOURNISSEURS["gemini"], "url": self.url + "/v1"}
        with mock.patch.dict(ia.FOURNISSEURS, {"gemini": gemini}):
            config = self.config(fournisseur="gemini", cle="secret", modele="mistral:latest")
            config.rediger_reponse("question", [])
            self.assertEqual(FauxServeurOpenAI.recu[-1]["reasoning_effort"], "low")
            FauxServeurOpenAI.refuser_options = True
            try:
                self.assertEqual(config.rediger_reponse("question", []), "Le filet mesure 1,524 m [1].")
            finally:
                FauxServeurOpenAI.refuser_options = False
            self.assertNotIn("reasoning_effort", FauxServeurOpenAI.recu[-1])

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


class FauxRelais(BaseHTTPRequestHandler):
    """Imite le relais en ligne : /etat et /ia/<fournisseur>/..., avec une clé Gemini côté relais."""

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

    def do_GET(self):
        FauxRelais.recu.append((self.path, self.headers.get("Origin"), self.headers.get("Authorization")))
        if self.headers.get("Origin") != "http://127.0.0.1":
            return self._json({"erreur": "origine non autorisée"}, 403)
        if self.path == "/etat":
            return self._json({"cleServeur": ["gemini"]})
        if self.path == "/ia/gemini/models":
            return self._json({"data": [{"id": "models/gemini-2.5-flash"}]})
        self._json({"erreur": "route inconnue"}, 404)


class TestRelais(unittest.TestCase):
    def test_appels_par_le_relais(self):
        serveur = ThreadingHTTPServer(("127.0.0.1", 0), FauxRelais)
        threading.Thread(target=serveur.serve_forever, daemon=True).start()
        try:
            config = ConfigIA(fichier=Path(tempfile.mkdtemp()) / "c.json", fournisseur="gemini")
            config.relais = f"http://127.0.0.1:{serveur.server_address[1]}"
            self.assertEqual(config.url, f"{config.relais}/ia/gemini")
            self.assertFalse(config.cle_requise())                      # le relais fournit une clé Gemini
            self.assertEqual(config.tester(), ["gemini-2.5-flash"])
            chemin, origine, autorisation = FauxRelais.recu[-1]
            self.assertEqual((chemin, origine, autorisation), ("/ia/gemini/models", "http://127.0.0.1", None))
            publique = config.publique()
            self.assertTrue(publique["relais"]["actif"])
            self.assertEqual(publique["relais"]["cleServeur"], ["gemini"])
            # décoché : appel direct au fournisseur, clé de nouveau nécessaire
            config.modifier(via_relais=False)
            self.assertEqual(config.url, FOURNISSEURS["gemini"]["url"])
            self.assertTrue(config.cle_requise())
            self.assertFalse(json.loads(config.fichier.read_text())["via_relais"])
        finally:
            serveur.shutdown()
