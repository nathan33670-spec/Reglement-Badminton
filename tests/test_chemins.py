"""Tests du choix du dossier de données (version portable)."""

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from reglement_badminton import chemins


class TestChemins(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        racine = Path(self.tmp.name)
        self.programme = racine / "programme"
        self.programme.mkdir()
        self.config = racine / "config"
        self.correctifs = [
            mock.patch.object(chemins, "dossier_programme", return_value=self.programme),
            mock.patch.object(chemins, "dossier_config_utilisateur", return_value=self.config),
            mock.patch.object(chemins, "EST_PORTABLE", True),
            mock.patch.dict(os.environ, {"REGLEMENT_DATA": ""}),
        ]
        for c in self.correctifs:
            c.start()

    def tearDown(self):
        for c in self.correctifs:
            c.stop()
        chemins._dossier = None
        self.tmp.cleanup()

    def memo(self):
        return json.loads((self.programme / chemins.NOM_MEMO).read_text())["dossier_donnees"]

    def test_defaut_a_cote_du_programme(self):
        with mock.patch("sys.stdin") as entree:
            entree.isatty.return_value = False  # pas de console : valeur par défaut
            dossier = chemins.choisir()
        self.assertEqual(dossier, (self.programme / "data").resolve())
        self.assertEqual(self.memo(), str(dossier))

    def test_choix_saisi_puis_memorise(self):
        voulu = Path(self.tmp.name) / "Mes données"
        with mock.patch("sys.stdin") as entree, mock.patch("builtins.input", return_value=str(voulu)), \
                mock.patch("builtins.print"):
            entree.isatty.return_value = True
            self.assertEqual(chemins.choisir(), voulu.resolve())
        self.assertTrue(voulu.is_dir())
        chemins._dossier = None
        with mock.patch("builtins.input", side_effect=AssertionError("ne doit plus demander")):
            self.assertEqual(chemins.choisir(), voulu.resolve())

    def test_entree_vide_donne_le_defaut(self):
        with mock.patch("sys.stdin") as entree, mock.patch("builtins.input", return_value=""), \
                mock.patch("builtins.print"):
            entree.isatty.return_value = True
            self.assertEqual(chemins.choisir(), (self.programme / "data").resolve())

    def test_option_data_prioritaire(self):
        autre = Path(self.tmp.name) / "autre"
        self.assertEqual(chemins.choisir(str(autre)), autre.resolve())
        self.assertEqual(self.memo(), str(autre.resolve()))
        self.assertEqual(chemins.fichier_corpus(), autre.resolve() / "corpus.json")

    def test_programme_en_lecture_seule(self):
        with mock.patch.object(chemins, "_modifiable", side_effect=lambda d: d != self.programme):
            self.assertEqual(chemins.dossier_par_defaut(), Path.home() / "ReglementBadminton-data")


if __name__ == "__main__":
    unittest.main()
