"""Lance les tests JavaScript du relais de suggestions (node --test), si Node.js est installé."""

import shutil
import subprocess
import unittest
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent


@unittest.skipUnless(shutil.which("node"), "Node.js absent")
class TestRelais(unittest.TestCase):
    def test_worker(self):
        r = subprocess.run(["node", "--test", "relais-suggestions/worker.test.mjs"], cwd=RACINE,
                           capture_output=True, text=True, encoding="utf-8", timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
