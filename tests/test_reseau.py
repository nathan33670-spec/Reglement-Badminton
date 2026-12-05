"""Tests du choix des certificats (proxy d'entreprise)."""

import os
import ssl
import tempfile
import unittest
import urllib.error
from unittest import mock

from reglement_badminton import reseau

VARIABLES = {v: "" for v in reseau.VARIABLES_CA}


class TestReseau(unittest.TestCase):
    def tearDown(self):
        reseau.definir_fichier_ca(None)

    def test_erreur_certificat_reconnue(self):
        erreur = urllib.error.URLError(ssl.SSLCertVerificationError("CERTIFICATE_VERIFY_FAILED"))
        self.assertTrue(reseau.est_erreur_certificat(erreur))
        self.assertFalse(reseau.est_erreur_certificat(urllib.error.URLError("timed out")))

    def test_fichier_ca_introuvable(self):
        with self.assertRaises(SystemExit):
            reseau.definir_fichier_ca("/nexiste/pas.pem")

    def test_priorite_option_puis_variables(self):
        with tempfile.NamedTemporaryFile(suffix=".pem") as option, tempfile.NamedTemporaryFile(suffix=".pem") as variable, \
                mock.patch("ssl.create_default_context") as creer, \
                mock.patch.dict(os.environ, {**VARIABLES, "REGLEMENT_CA_BUNDLE": variable.name}):
            reseau.contexte_ssl()
            creer.assert_called_with(cafile=variable.name)
            reseau.definir_fichier_ca(option.name)
            reseau.contexte_ssl()
            creer.assert_called_with(cafile=option.name)

    def test_magasin_systeme_par_defaut(self):
        with mock.patch.dict(os.environ, VARIABLES):
            contexte = reseau.contexte_ssl()
        try:
            import truststore  # noqa: F401
            self.assertEqual(reseau.origine_certificats, "magasin de certificats du système")
        except ImportError:
            self.assertIn("par défaut", reseau.origine_certificats)
        self.assertEqual(contexte.verify_mode, ssl.CERT_REQUIRED)  # vérification jamais désactivée


if __name__ == "__main__":
    unittest.main()
