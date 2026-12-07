"""Crée l'archive de release : l'exécutable portable + LISEZMOI.txt.

    python outils/empaqueter.py <version> <nom-plateforme>

Windows et macOS : .zip ; Linux : .tar.gz (droits d'exécution conservés).
"""

import sys
import tarfile
import zipfile
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent


def main(version: str, plateforme: str) -> Path:
    exe = next(p for p in (RACINE / "dist").iterdir() if p.name.startswith("ReglementBadminton"))
    lisezmoi = (RACINE / "outils" / "LISEZMOI.txt").read_text(encoding="utf-8").replace("{version}", version)
    dossier = f"ReglementBadminton-{version}-{plateforme}"
    sortie = RACINE / "dist" / "release"
    sortie.mkdir(parents=True, exist_ok=True)
    if plateforme.startswith("linux"):
        archive = sortie / f"{dossier}.tar.gz"
        (RACINE / "dist" / "LISEZMOI.txt").write_text(lisezmoi, encoding="utf-8")
        with tarfile.open(archive, "w:gz") as tar:
            tar.add(exe, f"{dossier}/{exe.name}")
            tar.add(RACINE / "dist" / "LISEZMOI.txt", f"{dossier}/LISEZMOI.txt")
    else:
        archive = sortie / f"{dossier}.zip"
        with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as zf:
            info = zipfile.ZipInfo.from_file(exe, f"{dossier}/{exe.name}")
            info.external_attr = (0o100755 << 16)  # exécutable sous macOS
            info.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(info, exe.read_bytes())
            # Fins de ligne Windows pour le Bloc-notes.
            texte = lisezmoi.replace("\n", "\r\n") if plateforme.startswith("windows") else lisezmoi
            info = zipfile.ZipInfo(f"{dossier}/LISEZMOI.txt", date_time=info.date_time)
            info.external_attr = (0o100644 << 16)
            info.compress_type = zipfile.ZIP_DEFLATED
            zf.writestr(info, texte)
    print(archive)
    return archive


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
