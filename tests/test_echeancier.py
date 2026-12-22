"""Échéancier (statique/echeancier.js) : règles du RGC et cohérence de la programmation. Nécessite Node.js."""

import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SCRIPT = """
require(process.argv[2]);
const cas = JSON.parse(require("fs").readFileSync(process.argv[3], "utf8"));
const E = globalThis.Echeancier;
const sortie = {
  poules: Object.fromEntries([6, 7, 8, 9, 10, 11, 12, 13, 32, 40].map((n) => [n, [3, 4, 5, 6].map((t) => E.repartirPoules(n, t))])),
  resultats: Object.fromEntries(Object.entries(cas).map(([nom, c]) => [nom, E.verifier(c)])),
};
const surcharge = cas.tout_le_jour_1;
const reparti = E.repartirJours(surcharge), propose = E.proposer(surcharge);
sortie.repartition = { series: reparti.config.series, faisable: reparti.verification.faisable, attente: reparti.verification.attente,
  note: E.note(reparti.verification, reparti.config) };
sortie.proposition = { series: propose.config.series, faisable: propose.verification.faisable, conforme: propose.verification.conforme,
  attente: propose.verification.attente };
sortie.noteSaisie = E.note(E.verifier(surcharge), surcharge);
const ia = E.lirePropositionIA(surcharge, 'Voici ma proposition :\\n```json\\n{"series":[{"index":0,"format":"XX","taillePoule":9,"sortants":5,"jourDebut":1,"jourFin":7,"inscrits":999},{"index":42,"format":"ED"}],"explication":"ok"}\\n```');
sortie.ia = { serie0: ia.config.series[0], nb: ia.config.series.length, explication: ia.explication };
try { E.lirePropositionIA(surcharge, "Je ne sais pas."); sortie.iaErreur = null; } catch (e) { sortie.iaErreur = e.message; }
sortie.messageIA = JSON.parse(E.messageIA(surcharge));
process.stdout.write(JSON.stringify(sortie));
"""

JOURS_2 = [{"debut": "08:00", "fin": "22:00", "terrains": 7}, {"debut": "08:00", "fin": "19:00", "terrains": 7}]
EXEMPLE = {
    "niveau": "departemental", "type": "ouverte", "repos": 20, "marge": 10, "margeFinales": 10, "jours": JOURS_2,
    "series": [
        {"nom": "SH", "discipline": "SH", "inscrits": 24, "format": "POED", "taillePoule": 4, "sortants": 2, "jourDebut": 0, "jourFin": 0},
        {"nom": "SD", "discipline": "SD", "inscrits": 12, "format": "POED", "taillePoule": 3, "sortants": 1, "jourDebut": 0, "jourFin": 0},
        {"nom": "SH2", "discipline": "SH", "inscrits": 32, "format": "ED", "jourDebut": 0, "jourFin": 0},
        {"nom": "DH", "discipline": "DH", "inscrits": 16, "format": "POED", "taillePoule": 4, "sortants": 2, "jourDebut": 1, "jourFin": 1},
        {"nom": "DD", "discipline": "DD", "inscrits": 6, "format": "PO", "jourDebut": 1, "jourFin": 1},
    ],
}


def variante(**changements):
    c = json.loads(json.dumps(EXEMPLE))
    c.update(changements)
    return c


def serie(**s):
    return {"nom": "X", "discipline": "SH", "inscrits": 16, "format": "POED", "taillePoule": 4, "sortants": 2,
            "jourDebut": 0, "jourFin": 0, **s}


CAS = {
    "exemple": EXEMPLE,
    "trop_peu_de_terrains": variante(jours=[{"debut": "08:00", "fin": "19:00", "terrains": 3}], series=EXEMPLE["series"][:3]),
    "poule_unique_9": variante(series=[serie(format="PO", inscrits=9)]),
    "ed_6": variante(series=[serie(format="ED", inscrits=6)]),
    "poules_40": variante(series=[serie(inscrits=40)]),
    "poules_5_inscrits": variante(series=[serie(inscrits=5)]),
    "sortants_3": variante(series=[serie(sortants=3)]),
    "repos_15": variante(repos=15),
    "fin_apres_19h": variante(jours=[{"debut": "08:00", "fin": "22:00", "terrains": 4}], series=EXEMPLE["series"][:3]),
    "fin_apres_19h_veille_ferie": variante(jours=[{"debut": "08:00", "fin": "22:00", "terrains": 4, "veilleFerie": True}],
                                           series=EXEMPLE["series"][:3]),
    "huit_matchs_par_jour": variante(series=[serie(inscrits=18, taillePoule=6, sortants=2)]),   # 3x6 → 5 + 3 tours = 8
    "neuf_matchs_par_jour": variante(series=[serie(inscrits=32, taillePoule=6, sortants=2)]),   # poules de 5-6 → 5 + 4 tours
    "debut_7h": variante(jours=[{"debut": "07:00", "fin": "19:00", "terrains": 7}], series=EXEMPLE["series"][:1]),
    "tableau_incomplet": variante(series=[serie(inscrits=24, taillePoule=4, sortants=2)]),
    "tout_le_jour_1": variante(series=[dict(s, jourDebut=0, jourFin=0) for s in EXEMPLE["series"]] + [
        {"nom": "DX", "discipline": "DX", "inscrits": 16, "format": "POED", "taillePoule": 4, "sortants": 1, "jourDebut": 0, "jourFin": 0},
        {"nom": "SD2", "discipline": "SD", "inscrits": 16, "format": "POED", "taillePoule": 4, "sortants": 2, "jourDebut": 0, "jourFin": 0}]),
}


@unittest.skipUnless(shutil.which("node"), "Node.js absent")
class TestEcheancier(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as dossier:
            script, cas = Path(dossier) / "s.js", Path(dossier) / "cas.json"
            script.write_text(SCRIPT, encoding="utf-8")
            cas.write_text(json.dumps(CAS), encoding="utf-8")
            sortie = subprocess.run(["node", str(script), str(RACINE / "reglement_badminton" / "statique" / "echeancier.js"),
                                     str(cas)], capture_output=True, text=True, encoding="utf-8", check=True, timeout=120).stdout
        cls.donnees = json.loads(sortie)
        cls.r = cls.donnees["resultats"]

    def textes(self, nom):
        return " ".join(e["texte"] for e in self.r[nom]["erreurs"])

    def test_poules_annexe_12(self):
        # Répartitions de l'annexe 12 du RGC (poules de 3 à 6, écart de 1 au plus)
        attendu = {6: [[3, 3]], 7: [[3, 4]], 8: [[4, 4]], 9: [[3, 3, 3], [4, 5]], 10: [[3, 3, 4], [5, 5]],
                   11: [[3, 4, 4], [5, 6]], 12: [[3, 3, 3, 3], [4, 4, 4], [6, 6]]}
        for n, possibles in attendu.items():
            for r in self.donnees["poules"][str(n)]:
                self.assertIn(r, possibles, n)
        for n in ("13", "32", "40"):
            for r in self.donnees["poules"][n]:
                self.assertLessEqual(len(r), 10)
                self.assertLessEqual(max(r) - min(r), 1)
                self.assertEqual(sum(r), int(n))

    def test_exemple_passe_et_conforme(self):
        r = self.r["exemple"]
        self.assertTrue(r["faisable"], self.textes("exemple"))
        self.assertTrue(r["conforme"], self.textes("exemple"))
        self.assertEqual(r["totalMatchs"], sum(s["nbMatchs"] for s in r["series"]))
        self.assertEqual(r["series"][2]["nbMatchs"], 31)          # ED de 32 : 31 matchs
        self.assertEqual(r["series"][4]["nbMatchs"], 15)          # poule unique de 6 : 15 matchs
        self.assertEqual(r["series"][0]["resume"], "6 poules de 4, 2 sortants par poule → tableau final de 12")

    def test_programmation_coherente(self):
        r = self.r["exemple"]
        repos = r["parametres"]["repos"]
        # pas de chevauchement sur un terrain
        for jour in range(2):
            for terrain in range(7):
                ms = sorted((m for m in r["matchs"] if m["jour"] == jour and m["terrain"] == terrain), key=lambda m: m["debutMin"])
                for a, b in zip(ms, ms[1:]):
                    self.assertLessEqual(a["finMin"], b["debutMin"] + 1e-6)
        # dans les limites du jour
        for m in r["matchs"]:
            j = r["parametres"]["jours"][m["jour"]]
            self.assertGreaterEqual(m["debutMin"], j["debut"])
            self.assertLessEqual(m["finMin"], j["fin"] + 1e-6)
        # l'élimination directe commence après les poules + repos
        for i, s in enumerate(r["series"]):
            poules = [m for m in r["matchs"] if m["serie"] == i and m["phase"] == "poule"]
            ed = [m for m in r["matchs"] if m["serie"] == i and m["phase"] == "ed"]
            if poules and ed:
                fin_poules = max(m["jour"] * 1440 + m["finMin"] for m in poules)
                debut_ed = min(m["jour"] * 1440 + m["debutMin"] for m in ed)
                self.assertGreaterEqual(debut_ed, fin_poules + repos - 1e-6, s["nom"])

    def test_pas_assez_de_terrains(self):
        r = self.r["trop_peu_de_terrains"]
        self.assertFalse(r["faisable"])
        self.assertIn("ne trouvent pas de place", self.textes("trop_peu_de_terrains"))

    def test_formats_non_conformes(self):
        self.assertIn("limite la poule unique à 7", self.textes("poule_unique_9"))
        self.assertIn("au moins 8", self.textes("ed_6"))
        self.assertIn("33", self.textes("poules_40"))
        self.assertIn("au moins 6", self.textes("poules_5_inscrits"))
        self.assertIn("1 ou 2", self.textes("sortants_3"))
        for nom in ("poule_unique_9", "ed_6", "poules_40", "poules_5_inscrits", "sortants_3"):
            self.assertFalse(self.r[nom]["conforme"], nom)

    def test_horaires_rgc_2_16(self):
        self.assertIn("entre 20 et 30", self.textes("repos_15"))
        self.assertIn("ne doit pas se terminer après 19:00", self.textes("fin_apres_19h"))
        self.assertFalse(self.r["fin_apres_19h"]["conforme"])
        self.assertNotIn("se terminer après", self.textes("fin_apres_19h_veille_ferie"))
        self.assertIn("avant 8 h 00", " ".join(a["texte"] for a in self.r["debut_7h"]["alertes"]))

    def test_huit_matchs_par_jour(self):
        self.assertEqual(self.r["huit_matchs_par_jour"]["series"][0]["maxMatchsJoueur"], 8)
        self.assertNotIn("8 au plus", self.textes("huit_matchs_par_jour"))               # 8 : autorisé
        self.assertEqual(self.r["neuf_matchs_par_jour"]["series"][0]["maxMatchsJoueur"], 9)
        self.assertIn("8 au plus par jour", self.textes("neuf_matchs_par_jour"))

    def test_tableau_incomplet_suggestions(self):
        alertes = " ".join(a["texte"] for a in self.r["tableau_incomplet"]["alertes"])
        self.assertIn("pas « complet »", alertes)
        self.assertIn("tableau de 16", alertes)


    def test_attente_des_joueurs(self):
        r = self.r["exemple"]
        self.assertLessEqual(r["attente"]["max"], r["parametres"]["attenteMax"])   # objectif 2 h tenu
        for s in r["series"]:
            self.assertIn("moyenne", s["attente"])
            self.assertIsNotNone(s["premierMatch"])

    def test_repartition_des_jours(self):
        self.assertFalse(self.r["tout_le_jour_1"]["faisable"])                      # tout le jour 1 : ne passe pas
        rep = self.donnees["repartition"]
        self.assertTrue(rep["faisable"])
        self.assertEqual({s["jourDebut"] for s in rep["series"]} | {s["jourFin"] for s in rep["series"]}, {0, 1})
        self.assertLess(rep["note"], self.donnees["noteSaisie"])
        for avant, apres in zip(CAS["tout_le_jour_1"]["series"], rep["series"]):  # seuls les jours changent
            self.assertEqual((avant["format"], avant["inscrits"]), (apres["format"], apres["inscrits"]))

    def test_proposition_de_l_application(self):
        prop = self.donnees["proposition"]
        self.assertTrue(prop["faisable"])
        self.assertTrue(prop["conforme"])
        for avant, apres in zip(CAS["tout_le_jour_1"]["series"], prop["series"]):
            self.assertEqual(avant["inscrits"], apres["inscrits"])
            self.assertEqual(avant["discipline"], apres["discipline"])

    def test_proposition_ia_lue_et_controlee(self):
        s0 = self.donnees["ia"]["serie0"]
        avant = CAS["tout_le_jour_1"]["series"][0]
        self.assertEqual(s0["format"], avant["format"])           # format inconnu ignoré
        self.assertEqual(s0["taillePoule"], avant["taillePoule"])  # 9 refusé
        self.assertEqual(s0["sortants"], avant["sortants"])        # 5 refusé
        self.assertEqual(s0["inscrits"], avant["inscrits"])        # l'IA ne change pas les inscrits
        self.assertEqual((s0["jourDebut"], s0["jourFin"]), (1, 1))  # jour 7 inexistant ramené
        self.assertEqual(self.donnees["ia"]["nb"], len(CAS["tout_le_jour_1"]["series"]))
        self.assertIn("JSON", self.donnees["iaErreur"])
        msg = self.donnees["messageIA"]
        self.assertEqual(len(msg["series"]), len(CAS["tout_le_jour_1"]["series"]))
        self.assertIn("verification", msg)


if __name__ == "__main__":
    unittest.main()
