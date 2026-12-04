"""Tests du moteur de recherche (sur un mini-corpus, sans téléchargement)."""

import unittest

from reglement_badminton.moteur import Moteur, jetons, raciner, sans_accents

CORPUS = {
    "saison": "test",
    "source": "test",
    "documents": [
        {
            "id": "ROB", "titre": "Règles officielles", "categorie": "Règles du jeu", "url": "", "fichier": "",
            "pages": [
                "1. LE TERRAIN\n1.7. Le filet doit avoir une hauteur de 760 mm et une longueur d'au moins 6,1 mètres.",
                "16.2. Les intervalles\n16.2.1. d'une durée n'excédant pas 60 secondes, dans chaque set, lorsque le score atteint 11 points.",
            ],
        },
        {
            "id": "GUI07.04", "titre": "Gestion des cartons", "categorie": "Discipline", "url": "", "fichier": "",
            "pages": ["3.1. Cartons noirs\nUn carton noir entraîne la disqualification immédiate du joueur de la compétition en cours."],
        },
    ],
}


class TestNormalisation(unittest.TestCase):
    def test_accents(self):
        self.assertEqual(sans_accents("Règlement général"), "Reglement general")

    def test_pluriels(self):
        self.assertEqual(raciner("sets"), raciner("set"))
        self.assertEqual(raciner("cartons"), raciner("carton"))

    def test_mots_vides(self):
        self.assertNotIn("le", jetons("le filet"))


class TestMoteur(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.moteur = Moteur(CORPUS)

    def premier(self, question):
        return self.moteur.interroger(question)["passages"][0]

    def test_filet(self):
        p = self.premier("Quelle est la hauteur du filet ?")
        self.assertEqual(p["doc_id"], "ROB")
        self.assertIn("760 mm", p["texte"])

    def test_synonyme_pause(self):
        self.assertIn("60 secondes", self.premier("Combien dure la pause entre les points ?")["texte"])

    def test_carton(self):
        self.assertEqual(self.premier("que signifie un carton noir")["doc_id"], "GUI07.04")

    def test_filtre_documents(self):
        r = self.moteur.interroger("carton", documents={"ROB"})
        self.assertTrue(all(p["doc_id"] == "ROB" for p in r["passages"]))

    def test_question_vide_de_sens(self):
        self.assertEqual(self.moteur.interroger("zzzz")["passages"], [])


if __name__ == "__main__":
    unittest.main()
