"""Version en ligne : le moteur JavaScript (moteur.js) doit répondre comme le moteur Python.

Nécessite Node.js (test ignoré sinon) et le dossier reglements/ du dépôt.
"""

import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from reglement_badminton.moteur import Moteur

RACINE = Path(__file__).resolve().parent.parent
CORPUS = RACINE / "reglements" / "corpus.json"

QUESTIONS = [
    "Combien de temps dure l'intervalle à 11 points ?",
    "Un conseiller peut-il coacher pendant un échange ?",
    "Que risque un joueur forfait sans justificatif ?",
    "À quelle hauteur doit être le filet ?",
    "Que signifie un carton noir ?",
    "Un minime peut-il jouer en senior en tournoi ?",
    "Quand le volant touche le filet au service, y a-t-il let ?",
    "Quelles sont les règles sur les tenues et la publicité ?",
    "règle 9.1.2",
    "Le JA peut-il disqualifier un joueur en retard ?",
    "surclassement des poussins en interclubs",
    "TDS et tirage au sort",
    "zzzz",
]

SCRIPT_NODE = """
const fs = require("fs");
require(process.argv[2]);
const index = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const questions = JSON.parse(fs.readFileSync(process.argv[4], "utf8"));
const m = globalThis.creerMoteur(index);
const r = questions.map(([q, docs]) => m.interroger(q, 8, docs));
process.stdout.write(JSON.stringify(r));
"""


def resume(resultat):
    return {
        "passages": [(p["doc_id"], p["page"], p["texte"]) for p in resultat["passages"]],
        "phrases": [p["texte"] for p in resultat["reponse_courte"]],
        "termes": resultat["termes"],
    }


@unittest.skipUnless(shutil.which("node") and CORPUS.exists(), "Node.js ou reglements/corpus.json absent")
class TestPariteMoteurs(unittest.TestCase):
    def test_memes_resultats(self):
        import sys

        sys.path.insert(0, str(RACINE / "outils"))
        from construire_site import construire_index

        corpus = json.loads(CORPUS.read_text(encoding="utf-8"))
        moteur = Moteur(corpus)
        cas = [(q, []) for q in QUESTIONS] + [("carton", ["GUI07.04", "ROB"])]
        with tempfile.TemporaryDirectory() as dossier:
            index, questions, script = (Path(dossier) / n for n in ("index.json", "q.json", "s.js"))
            index.write_text(json.dumps(construire_index(corpus), ensure_ascii=False), encoding="utf-8")
            questions.write_text(json.dumps(cas, ensure_ascii=False), encoding="utf-8")
            script.write_text(SCRIPT_NODE)
            sortie = subprocess.run(
                ["node", str(script), str(RACINE / "reglement_badminton" / "statique" / "moteur.js"), str(index), str(questions)],
                capture_output=True, text=True, encoding="utf-8", check=True,
            ).stdout
        for (question, docs), js in zip(cas, json.loads(sortie)):
            with self.subTest(question=question):
                py = moteur.interroger(question, 8, set(docs) or None)
                self.assertEqual(resume(js), resume(py))


if __name__ == "__main__":
    unittest.main()
