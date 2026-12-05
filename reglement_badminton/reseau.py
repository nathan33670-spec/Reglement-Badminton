"""Accès réseau compatible avec les proxys d'entreprise.

Beaucoup d'entreprises inspectent le trafic HTTPS avec un proxy qui présente
son propre certificat. Ce certificat est installé dans le magasin du système
(Trousseau macOS, magasin Windows…), mais Python ne le consulte pas toujours :
d'où l'erreur ``CERTIFICATE_VERIFY_FAILED``.

On utilise donc, dans cet ordre :
1. un fichier de certificats indiqué explicitement (``--ca`` ou variables
   ``REGLEMENT_CA_BUNDLE``, ``REQUESTS_CA_BUNDLE``, ``CURL_CA_BUNDLE``,
   ``SSL_CERT_FILE``) ;
2. le magasin de certificats du système, grâce au module ``truststore`` ;
3. à défaut, les certificats par défaut de Python.

La vérification des certificats n'est jamais désactivée. Le proxy lui-même
(variables ``HTTPS_PROXY``/``HTTP_PROXY`` ou réglages système) est pris en
compte automatiquement par ``urllib``.
"""

from __future__ import annotations

import os
import ssl
import urllib.error
import urllib.request

VARIABLES_CA = ("REGLEMENT_CA_BUNDLE", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE", "SSL_CERT_FILE")

_fichier_ca: str | None = None
_ouvreur: urllib.request.OpenerDirector | None = None
origine_certificats = ""


def definir_fichier_ca(chemin: str | None) -> None:
    """Impose un fichier de certificats (option ``--ca``)."""
    global _fichier_ca, _ouvreur
    if chemin and not os.path.isfile(os.path.expanduser(chemin)):
        raise SystemExit(f"⚠ Fichier de certificats introuvable : {chemin}")
    _fichier_ca = os.path.expanduser(chemin) if chemin else None
    _ouvreur = None


def contexte_ssl() -> ssl.SSLContext:
    global origine_certificats
    fichier = _fichier_ca or next((os.environ[v] for v in VARIABLES_CA if os.environ.get(v)), None)
    if fichier:
        if not os.path.isfile(fichier):
            raise SystemExit(f"⚠ Fichier de certificats introuvable : {fichier} (variable d'environnement)")
        origine_certificats = f"fichier {fichier}"
        return ssl.create_default_context(cafile=fichier)
    try:
        import truststore

        origine_certificats = "magasin de certificats du système"
        return truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    except ImportError:
        origine_certificats = "certificats par défaut de Python (module truststore absent)"
        return ssl.create_default_context()


def ouvrir(requete: urllib.request.Request | str, timeout: float):
    """Équivalent de ``urllib.request.urlopen`` avec les bons certificats."""
    global _ouvreur
    if _ouvreur is None:
        _ouvreur = urllib.request.build_opener(urllib.request.HTTPSHandler(context=contexte_ssl()))
    return _ouvreur.open(requete, timeout=timeout)


def est_erreur_certificat(erreur: BaseException) -> bool:
    raison = getattr(erreur, "reason", erreur)
    return isinstance(raison, ssl.SSLCertVerificationError) or "CERTIFICATE_VERIFY_FAILED" in str(erreur)


AIDE_CERTIFICAT = """
Le certificat HTTPS du site n'a pas pu être vérifié. C'est presque toujours dû à
un proxy d'entreprise qui inspecte le trafic avec son propre certificat.

Solutions (de la plus simple à la plus manuelle) :
  1. Installer le module qui utilise les certificats du système (Trousseau macOS,
     Windows…), puis relancer :
         python3 -m pip install -r requirements.txt
  2. Indiquer le fichier de certificats de l'entreprise (fourni par le service
     informatique, format PEM) :
         python3 app.py --ca /chemin/vers/certificat-entreprise.pem
     ou : export REGLEMENT_CA_BUNDLE=/chemin/vers/certificat-entreprise.pem
  3. Sur macOS, pour exporter les certificats du Trousseau dans un fichier :
         security find-certificate -a -p /Library/Keychains/System.keychain \\
           /System/Library/Keychains/SystemRootCertificates.keychain > ~/certificats.pem
         python3 app.py --ca ~/certificats.pem

Certificats utilisés lors de cet essai : {origine}
"""
