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
    "bandana",
    "Un joueur porte des bandes sportives et un serre-tête",
    "volnat qui touche le plafond",
    "intervale à 11 points",
    "le joueur insulte l'arbitre",
    "joueur avec un portable",
    "combien",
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
        "elargissement": resultat["elargissement"],
        "corrections": resultat["corrections"],
        "confiance": resultat["confiance"],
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


class TestConstructionSite(unittest.TestCase):
    def test_site_complet(self):
        import os
        import sys
        from unittest import mock

        sys.path.insert(0, str(RACINE / "outils"))
        import construire_site

        with tempfile.TemporaryDirectory() as dossier, \
                mock.patch.dict(os.environ, {"URL_RELAIS_SUGGESTIONS": "https://relais.exemple.workers.dev",
                                             "GITHUB_RUN_NUMBER": "77"}):
            sortie = construire_site.construire(Path(dossier) / "site")
            page = (sortie / "index.html").read_text(encoding="utf-8")
            for attendu in ("MODE_STATIQUE", "statique/moteur.js", "statique/ia.js", "statique/config.js",
                            'rel="manifest"'):
                self.assertIn(attendu, page)
            self.assertLess(page.index("ia.js"), page.index("app.js"))
            self.assertIn('relaisSuggestions: "https://relais.exemple.workers.dev"',
                          (sortie / "statique" / "config.js").read_text(encoding="utf-8"))
            sw = (sortie / "sw.js").read_text(encoding="utf-8")
            self.assertNotIn("__", sw.replace("__VERSION__", ""))
            self.assertIn(f"juge-arbitre-{construire_site.version_du_site()}", sw)
            self.assertTrue(construire_site.version_du_site().endswith(".77"))
            for fichier in json.loads(sw.split("const FICHIERS = ")[1].split(";\n")[0]):
                self.assertTrue((sortie / fichier).exists() or fichier == "./", fichier)
            index = json.loads((sortie / "donnees" / "index.json").read_text(encoding="utf-8"))
            self.assertTrue(index["version"].endswith(".77"))

    def test_relais_invalide_refuse(self):
        import sys

        sys.path.insert(0, str(RACINE / "outils"))
        import configurer

        for url in ("http://non-chiffre.exemple", 'https://x.exemple/"};alert(1)//', "javascript:alert(1)"):
            with self.assertRaises(SystemExit):
                configurer.verifier_url(url)
        self.assertEqual(configurer.verifier_url(""), "")


SCRIPT_IA = """
const fs = require("fs");
const memoire = {};
globalThis.localStorage = { getItem: (k) => memoire[k] ?? null, setItem: (k, v) => (memoire[k] = v), removeItem: (k) => delete memoire[k] };
globalThis.location = { origin: "https://exemple.github.io" };
const appels = [];
globalThis.fetch = async (url, options) => {
  const corps = options.body ? JSON.parse(options.body) : null;
  appels.push({ url, auth: options.headers.Authorization, corps });
  if (url.endsWith("/models")) return new Response(JSON.stringify({ data: [
    { id: "models/gemini-2.5-flash-lite" }, { id: "models/gemini-2.5-flash" }, { id: "models/text-embedding-004" }] }));
  if (corps.reasoning_effort) return new Response('{"error":"inconnu"}', { status: 400 });
  const recherche = corps.messages[0].content.includes("mots-clés");
  return new Response(JSON.stringify({ choices: [{ message: { content: recherche ? "volant, plafond ; faute." : "Faute [1]." } }] }));
};
require(process.argv[2]);
const config = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const moteur = { interroger: (q) => ({ passages: [{ doc_titre: "Règles", titres: ["13. Fautes"], page: 9, texte: "Le volant touche le plafond.", q }] }) };
(async () => {
  const ia = globalThis.creerIA(config, moteur);
  const sansCle = await ia.modifier({ fournisseur: "gemini" });
  const avecCle = await ia.modifier({ cle: " AIza-test " });
  const r = await ia.repondre("volant au plafond ?", [], true);
  const etat = await ia.etat();
  process.stdout.write(JSON.stringify({ sansCle, avecCle, r, etat, appels, stocke: JSON.parse(memoire["reglement-badminton-ia"]) }));
})();
"""


@unittest.skipUnless(shutil.which("node"), "Node.js absent")
class TestIANavigateur(unittest.TestCase):
    def test_gemini_depuis_le_navigateur(self):
        with tempfile.TemporaryDirectory() as dossier:
            script = Path(dossier) / "test.js"
            script.write_text(SCRIPT_IA, encoding="utf-8")
            sortie = subprocess.run(["node", str(script), str(RACINE / "reglement_badminton" / "statique" / "ia.js"),
                                     str(RACINE / "reglement_badminton" / "statique" / "ia_config.json")],
                                    capture_output=True, text=True, encoding="utf-8", check=True, timeout=60).stdout
        d = json.loads(sortie)
        self.assertIn("manquante", d["sansCle"]["erreur"])           # aucun appel sans clé
        self.assertEqual(d["avecCle"]["modeles"], ["gemini-2.5-flash", "gemini-2.5-flash-lite"])
        self.assertEqual(d["avecCle"]["modele_suggere"], "gemini-2.5-flash")
        self.assertNotIn("AIza-test", json.dumps(d["avecCle"]) + json.dumps(d["etat"]))  # clé jamais exposée
        self.assertEqual(d["stocke"]["fournisseurs"]["gemini"]["cle"], "AIza-test")
        self.assertTrue(all(a["auth"] == "Bearer AIza-test" for a in d["appels"]))
        self.assertTrue(all(a["url"].startswith("https://generativelanguage.googleapis.com/") for a in d["appels"]))
        self.assertEqual(d["r"]["mots_cles"], "volant plafond faute")
        self.assertEqual(d["r"]["reponse"], "Faute [1].")
        self.assertEqual(d["r"]["passages"][0]["q"], "volant au plafond ? volant plafond faute")
        chats = [a["corps"] for a in d["appels"] if a["corps"]]
        self.assertEqual([("reasoning_effort" in c) for c in chats], [True, False, True, False])  # repli sur 400
        self.assertIn("[1] Règles — 13. Fautes (page 9)", chats[-1]["messages"][1]["content"])
