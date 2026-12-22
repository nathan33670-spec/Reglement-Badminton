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


class TestSynonymesEtConfiance(unittest.TestCase):
    CORPUS_TENUE = {
        "saison": "test", "source": "test",
        "documents": CORPUS["documents"] + [{
            "id": "GUI03.07", "titre": "Tenues vestimentaires", "categorie": "Compétitions", "url": "", "fichier": "",
            "pages": ["1.3. Tenues\nAucun couvre-chef n'est autorisé en match, le bandeau sportif n'étant pas considéré "
                      "comme un couvre-chef.",
                      "1.4. Bande blanche\nLa bande blanche du filet est bordée d'une bande blanche repliée en deux, "
                      "la bande blanche est tendue."],
        }],
    }

    def setUp(self):
        self.moteur = Moteur(self.CORPUS_TENUE)

    def test_groupe_dans_les_deux_sens(self):
        for question in ("bandana", "joueur avec une casquette", "bandes sportives"):
            r = self.moteur.interroger(question, 3)
            self.assertIn("bandeau sportif", r["passages"][0]["texte"], question)

    def test_expression_de_plusieurs_mots(self):
        # « bande sportive » renvoie au bandeau, pas à la bande blanche du filet
        r = self.moteur.interroger("bande sportive", 3)
        self.assertIn("bandeau", r["elargissement"])
        self.assertIn("bandeau sportif", r["passages"][0]["texte"])

    def test_pas_de_confusion_par_racine(self):
        # « porte » ne doit pas déclencher les synonymes de « portable » (téléphone)
        self.assertNotIn("electron", self.moteur.analyser("il porte un short")["termes"])

    def test_faute_de_frappe(self):
        r = self.moteur.interroger("intervale", 3)
        self.assertEqual(r["corrections"], [["interval", ["intervalles"]]])
        self.assertEqual(r["passages"][0]["doc_id"], "ROB")

    def test_confiance(self):
        forte = self.moteur.interroger("carton noir disqualification", 3)["confiance"]
        partielle = self.moteur.interroger("carton noir pour un spectateur ivre au buffet", 3)["confiance"]
        nulle = self.moteur.interroger("zzzz", 3)["confiance"]
        self.assertEqual(forte["niveau"], "élevée")
        self.assertLess(partielle["pourcentage"], forte["pourcentage"])
        self.assertLessEqual(forte["pourcentage"], 95)
        self.assertEqual(nulle["pourcentage"], 0)

    def test_synonymes_personnels(self):
        import json
        import tempfile
        from pathlib import Path

        from reglement_badminton.moteur import FICHIER_SYNONYMES, charger_synonymes

        with tempfile.TemporaryDirectory() as dossier:
            perso = Path(dossier) / "synonymes.json"
            perso.write_text(json.dumps({"groupes": [["chouchou", "élastique à cheveux", "bandeau"]]}), encoding="utf-8")
            moteur = Moteur(self.CORPUS_TENUE, charger_synonymes(FICHIER_SYNONYMES, perso))
        r = moteur.interroger("chouchou", 3)
        self.assertEqual(r["passages"][0]["doc_id"], "GUI03.07")
