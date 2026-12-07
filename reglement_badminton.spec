# Fabrication de la version portable (un seul exécutable) avec PyInstaller :
#     pyinstaller reglement_badminton.spec
# Résultat : dist/ReglementBadminton (ou ReglementBadminton.exe sous Windows).
# -*- mode: python ; coding: utf-8 -*-
from PyInstaller.utils.hooks import collect_all

datas = [("reglement_badminton/statique", "reglement_badminton/statique")]
binaries, hiddenimports = [], ["truststore"]
for paquet in ("pypdfium2", "pypdfium2_raw"):
    d, b, h = collect_all(paquet)
    datas += d
    binaries += b
    hiddenimports += h

a = Analysis(
    ["app.py"],
    pathex=[],
    binaries=binaries,
    datas=datas,
    hiddenimports=hiddenimports,
    excludes=["tkinter", "unittest", "pydoc", "pypdf"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="ReglementBadminton",
    console=True,  # la console affiche l'adresse et permet de quitter
    upx=False,
    strip=False,
)
