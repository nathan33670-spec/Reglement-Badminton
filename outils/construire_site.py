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
import os
import shutil
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))

from reglement_badminton import moteur  # noqa: E402

sys.path.insert(0, str(RACINE / "outils"))
from configurer import depuis_environnement, ecrire_config  # noqa: E402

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
            "synonymes": m.synonymes["table"],
            "suffixes": list(moteur._SUFFIXES),
            "k1": moteur.Moteur.K1,
            "b": moteur.Moteur.B,
        },
        "idf": {t: round(v, 6) for t, v in m.idf.items()},
        "formes": m.formes,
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


def version_du_site() -> str:
    version = (RACINE / "VERSION").read_text(encoding="utf-8").strip()
    numero = os.environ.get("GITHUB_RUN_NUMBER")
    return f"{version}.{numero}" if numero else f"{version}-dev"


def ecrire_pwa(sortie: Path, version: str) -> None:
    """Application installable et utilisable hors ligne (gymnase sans réseau)."""
    shutil.copy(STATIQUE / "pwa" / "manifest.webmanifest", sortie / "manifest.webmanifest")
    a_mettre_en_cache = ["./", "index.html", "manifest.webmanifest", "donnees/index.json", "donnees/corpus.json"]
    a_mettre_en_cache += sorted(str(f.relative_to(sortie)).replace("\\", "/")
                                for f in (sortie / "statique").rglob("*") if f.is_file() and f.parent.name != "pwa")
    sw = (STATIQUE / "pwa" / "sw.js").read_text(encoding="utf-8")
    sw = sw.replace("__VERSION__", version).replace("__FICHIERS__", json.dumps(a_mettre_en_cache))
    (sortie / "sw.js").write_text(sw, encoding="utf-8")


def construire(sortie: Path) -> Path:
    corpus = json.loads((REGLEMENTS / "corpus.json").read_text(encoding="utf-8"))
    if sortie.exists():
        shutil.rmtree(sortie)
    (sortie / "donnees").mkdir(parents=True)

    index = construire_index(corpus)
    index["date_textes"] = date_des_textes()
    index["version"] = version = version_du_site()
    (sortie / "donnees" / "index.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")),
                                                   encoding="utf-8")
    shutil.copy(REGLEMENTS / "corpus.json", sortie / "donnees" / "corpus.json")
    shutil.copytree(REGLEMENTS / "pdf", sortie / "pdf")
    shutil.copytree(STATIQUE, sortie / "statique")
    ecrire_config(sortie / "statique" / "config.js", *depuis_environnement())
    ecrire_pwa(sortie, version)

    page = (STATIQUE / "index.html").read_text(encoding="utf-8")
    page = page.replace('<script src="statique/app.js"></script>',
                        '<script>window.MODE_STATIQUE = true;</script>\n'
                        '  <script src="statique/moteur.js"></script>\n'
                        '  <script src="statique/ia.js"></script>\n'
                        '  <script src="statique/app.js"></script>')
    page = page.replace('<meta name="theme-color"',
                        '<link rel="manifest" href="manifest.webmanifest">\n  <meta name="theme-color"')
    if "MODE_STATIQUE" not in page or "manifest" not in page:
        raise SystemExit("index.html : balise <script src=\"statique/app.js\"> introuvable")
    (sortie / "index.html").write_text(page, encoding="utf-8")
    (sortie / ".nojekyll").write_text("")  # servir les fichiers tels quels
    taille = sum(f.stat().st_size for f in sortie.rglob("*") if f.is_file()) / 1e6
    print(f"Site construit dans {sortie} ({len(index['passages'])} passages, {taille:.1f} Mo)")
    return sortie


if __name__ == "__main__":
    construire(Path(sys.argv[1]) if len(sys.argv) > 1 else RACINE / "site")
