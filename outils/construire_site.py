"""Construit la version GitHub Pages (site statique, sans serveur Python).

    python outils/construire_site.py [dossier_sortie]     # défaut : site/

Le site utilise la copie des textes du dossier ``reglements/`` du dépôt.
Il ne télécharge rien et ne peut pas se mettre à jour : pour de nouveaux
textes, mettre à jour ``reglements/`` (``python telecharger_textes.py --data
reglements --forcer``) puis republier.

Le découpage en passages et les statistiques BM25 sont calculés ici, en
Python, par le même moteur que l'application ; le navigateur (moteur.js)
n'a plus qu'à traiter la question.
"""

from __future__ import annotations

import datetime
import json
import shutil
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))

from reglement_badminton import moteur  # noqa: E402

REGLEMENTS = RACINE / "reglements"
STATIQUE = RACINE / "reglement_badminton" / "statique"


def construire_index(corpus: dict) -> dict:
    m = moteur.Moteur(corpus)
    position = {d["id"]: i for i, d in enumerate(corpus["documents"])}
    return {
        "saison": corpus["saison"],
        "source": corpus["source"],
        "documents": [
            {
                "id": d["id"],
                "titre": d["titre"],
                "categorie": d["categorie"],
                "pages": len(d["pages"]),
                "url": d["url"],
                "fichier": d["fichier"],
                "pdf_local": (REGLEMENTS / "pdf" / d["fichier"]).exists(),
            }
            for d in corpus["documents"]
        ],
        # Paramètres du moteur, pour que la question soit traitée comme en Python.
        "parametres": {
            "mots_vides": sorted(moteur.MOTS_VIDES),
            "synonymes": moteur.SYNONYMES,
            "suffixes": list(moteur._SUFFIXES),
            "k1": moteur.Moteur.K1,
            "b": moteur.Moteur.B,
        },
        "idf": {t: round(v, 6) for t, v in m.idf.items()},
        "longueur_moyenne": m.longueur_moyenne,
        "passages": [
            {
                "d": position[p.doc_id],
                "p": p.page,
                "t": p.titres,
                "x": p.texte,
                "j": dict(p.jetons),
                "l": p.longueur,
            }
            for p in m.passages
        ],
    }


def date_des_textes() -> str:
    pdfs = list((REGLEMENTS / "pdf").glob("*.pdf"))
    fichier = REGLEMENTS / "corpus.json"
    horodatage = max([fichier.stat().st_mtime] + [p.stat().st_mtime for p in pdfs])
    try:  # dans un dépôt git, la date du dernier commit de reglements/ est plus fiable
        import subprocess

        sortie = subprocess.run(["git", "log", "-1", "--format=%cs", "--", "reglements"], cwd=RACINE,
                                capture_output=True, text=True, check=True).stdout.strip()
        if sortie:
            return sortie
    except (OSError, subprocess.CalledProcessError):
        pass
    return datetime.date.fromtimestamp(horodatage).isoformat()


def construire(sortie: Path) -> Path:
    corpus = json.loads((REGLEMENTS / "corpus.json").read_text(encoding="utf-8"))
    if sortie.exists():
        shutil.rmtree(sortie)
    (sortie / "donnees").mkdir(parents=True)

    index = construire_index(corpus)
    index["date_textes"] = date_des_textes()
    (sortie / "donnees" / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")),
                                                   encoding="utf-8")
    shutil.copy(REGLEMENTS / "corpus.json", sortie / "donnees" / "corpus.json")
    shutil.copytree(REGLEMENTS / "pdf", sortie / "pdf")
    shutil.copytree(STATIQUE, sortie / "statique")

    page = (STATIQUE / "index.html").read_text(encoding="utf-8")
    page = page.replace('<script src="statique/app.js"></script>',
                        '<script>window.MODE_STATIQUE = true;</script>\n'
                        '  <script src="statique/moteur.js"></script>\n'
                        '  <script src="statique/app.js"></script>')
    if "MODE_STATIQUE" not in page:
        raise SystemExit("index.html : balise <script src=\"statique/app.js\"> introuvable")
    (sortie / "index.html").write_text(page, encoding="utf-8")
    (sortie / ".nojekyll").write_text("")  # servir les fichiers tels quels
    taille = sum(f.stat().st_size for f in sortie.rglob("*") if f.is_file()) / 1e6
    print(f"Site construit dans {sortie} ({len(index['passages'])} passages, {taille:.1f} Mo)")
    return sortie


if __name__ == "__main__":
    construire(Path(sys.argv[1]) if len(sys.argv) > 1 else RACINE / "site")
