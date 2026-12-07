# Règlement des compétitions de badminton — assistant 100 % local

Petite application Python pour **poser des questions** sur le règlement des compétitions de badminton (FFBaD)
et **consulter le texte brut** des règlements, avec une recherche plein texte.

- **Onglet « Poser une question »** : vous posez une question en français. Le moteur cherche les passages les plus
  pertinents (articles, numéros de règle, page) et affiche les phrases clés, avec des liens vers le texte complet
  et vers le PDF officiel.
- **Onglet « Consulter le règlement »** : liste de tous les textes, lecture du texte intégral, recherche dans tous
  les textes ou dans le texte ouvert (sans tenir compte des accents ni des majuscules, option « mot entier »),
  navigation d'une occurrence à l'autre (▲ ▼ ou Entrée / Maj+Entrée).
- **Onglet « Textes inclus »** : la liste des textes, avec un lien vers la source officielle.

## Version en ligne (GitHub Pages)

**https://nathan33670-spec.github.io/Reglement-Badminton/** : la même interface (questions, consultation, recherche),
sans rien installer. Tout se passe dans le navigateur : aucune question n'est envoyée à un serveur.

- Les textes sont la copie du dossier [`reglements/`](reglements/) du dépôt : ils **ne se mettent pas à jour**
  automatiquement (la date de la copie est affichée en haut de la page).
- Pas de réponse rédigée par IA dans cette version (elle demanderait un serveur).
- Le site est republié à chaque push sur `main` (workflow `.github/workflows/pages.yml`). Pour le construire
  localement : `python outils/construire_site.py` (résultat dans `site/`).
- Activation, une seule fois : *Settings › Pages › Build and deployment › Source : GitHub Actions*.

## Règlements actuels

Le dossier [`reglements/`](reglements/) contient les PDF officiels actuels et leur texte extrait, avec la liste des
sources. Mise à jour : `python telecharger_textes.py --data reglements --forcer`, puis commit du dossier.

## Version portable (sans installation)

Téléchargez l'archive de votre système dans les
[Releases](https://github.com/nathan33670-spec/Reglement-Badminton/releases/latest), décompressez-la et lancez
`ReglementBadminton` (`ReglementBadminton.exe` sous Windows). Aucune installation, aucun Python nécessaire.

| Système | Archive |
|---|---|
| Windows 10/11 64 bits | `ReglementBadminton-<version>-windows-x64.zip` |
| macOS Apple Silicon | `ReglementBadminton-<version>-macos-arm64.zip` |
| macOS Intel | `ReglementBadminton-<version>-macos-x64.zip` |
| Linux 64 bits | `ReglementBadminton-<version>-linux-x64.tar.gz` |

- **Dossier de données** : au premier lancement, le programme demande où le créer. Appuyez sur Entrée pour l'emplacement
  par défaut, un dossier `data` à côté du programme (ou `~/ReglementBadminton-data` si ce dossier n'est pas
  modifiable). Le choix est mémorisé dans `reglement-badminton.json`, à côté du programme.
  `--changer-dossier` repose la question, `--data CHEMIN` impose un dossier (variable `REGLEMENT_DATA`).
- **Clé USB** : copiez le programme et son dossier `data` : tout fonctionne hors ligne.
- Les programmes ne sont pas signés : Windows SmartScreen (« Informations complémentaires » › « Exécuter quand
  même ») et macOS Gatekeeper (clic droit › Ouvrir, ou `xattr -d com.apple.quarantine ReglementBadminton`) peuvent
  demander une confirmation au premier lancement.
- Une release est publiée automatiquement à **chaque push sur `main`** (workflow `.github/workflows/release.yml`,
  version `<VERSION>.<numéro de build>`). Pour fabriquer l'exécutable soi-même :
  `pip install -r requirements.txt pyinstaller && pyinstaller reglement_badminton.spec`.

## 100 % local

- L'interface est une page web servie par un petit serveur Python qui n'écoute **que sur votre ordinateur** (127.0.0.1).
- Aucune question n'est envoyée sur Internet : la recherche (algorithme BM25 avec normalisation du français et
  synonymes du badminton) tourne en local.
- Internet n'est utilisé **qu'une fois**, au premier lancement, pour télécharger les PDF officiels depuis le site de
  la FFBaD. Ensuite l'application fonctionne hors ligne.
- **Option IA** : un modèle de langage peut rédiger une réponse à partir des extraits trouvés, en citant ses sources.
  Sans serveur d'IA, l'application fonctionne normalement. Voir [Réponse rédigée par une IA](#réponse-rédigée-par-une-ia-optionnel).

## Installation et lancement

Python 3.9 ou plus récent est nécessaire (3.10 ou plus récent derrière un proxy d'entreprise).
Sur macOS et Linux, la commande s'appelle souvent `python3` au lieu de `python`.

```bash
python -m pip install -r requirements.txt   # une seule fois (pypdfium2, pour lire les PDF)
python app.py                               # ouvre l'application dans le navigateur
```

Au premier lancement, les textes sont téléchargés dans `donnees/` (environ 15 Mo) ; `--data` permet de choisir un
autre dossier. Options :

```bash
python app.py --port 9000 --sans-navigateur
python app.py --data ~/BadmintonDonnees                    # dossier de données choisi (mémorisé)
python app.py --ia-url http://192.168.1.20:11434/v1         # IA dans un Docker distant
python telecharger_textes.py --saison 2027-2028 --forcer   # mettre à jour les textes
python -m unittest discover -s tests                       # tests
```

### Derrière un proxy d'entreprise (erreur `CERTIFICATE_VERIFY_FAILED`)

Les proxys d'entreprise inspectent souvent le HTTPS avec leur propre certificat. Celui-ci est installé dans le
magasin de certificats du système (Trousseau macOS, Windows), mais Python ne le consulte pas toujours.

1. `python3 -m pip install -r requirements.txt` installe `truststore` : l'application utilise alors les certificats
   du système, ce qui suffit en général ;
2. sinon, indiquez le fichier de certificats (PEM) de l'entreprise :
   `python3 app.py --ca /chemin/certificat.pem` (ou la variable `REGLEMENT_CA_BUNDLE`). Les variables
   `REQUESTS_CA_BUNDLE`, `CURL_CA_BUNDLE` et `SSL_CERT_FILE` sont aussi reconnues ;
3. sur macOS, on peut exporter les certificats du Trousseau :
   ```bash
   security find-certificate -a -p /Library/Keychains/System.keychain \
     /System/Library/Keychains/SystemRootCertificates.keychain > ~/certificats.pem
   python3 app.py --ca ~/certificats.pem
   ```

La vérification des certificats n'est jamais désactivée. Le proxy (variables `HTTPS_PROXY` ou réglages système)
est pris en compte automatiquement.

## Réponse rédigée par une IA (optionnel)

L'application utilise l'**API compatible OpenAI** (`/v1/models`, `/v1/chat/completions`). Elle fonctionne donc avec :

- **Ollama sur cet ordinateur** (réglage par défaut : `http://127.0.0.1:11434/v1`) ;
- **Ollama dans un conteneur Docker**, sur cet ordinateur ou sur une autre machine du réseau ;
- tout autre serveur compatible OpenAI (LM Studio, vLLM, LocalAI…), avec une clé d'API si besoin.

### Ollama dans Docker

```bash
docker compose -f docker-compose.ollama.yml up -d                       # sur la machine Docker
docker compose -f docker-compose.ollama.yml exec ollama ollama pull mistral
```

(ou : `docker run -d --name ollama -p 11434:11434 -v ollama:/root/.ollama ollama/ollama`,
puis `docker exec ollama ollama pull mistral`)

### Régler l'adresse du serveur

Au choix, du plus prioritaire au moins prioritaire :

1. **En ligne de commande** : `python app.py --ia-url http://192.168.1.20:11434/v1 --ia-modele mistral`
   (et `--ia-cle …` si le serveur demande une clé) ;
2. **Dans l'application** : bouton **⚙ Réglages IA** → adresse, clé éventuelle → « Enregistrer et tester ».
   Le réglage est conservé dans `config_ia.json` (non versionné) ;
3. **Variables d'environnement** : `REGLEMENT_IA_URL`, `REGLEMENT_IA_CLE`, `REGLEMENT_IA_MODELE`.

L'adresse peut s'écrire `192.168.1.20:11434`, `http://serveur-docker:11434` ou avec `/v1` : le suffixe `/v1`
est ajouté s'il manque. Le modèle choisi dans la liste devient le modèle par défaut.

> Avec un serveur d'IA sur une autre machine, la question et les extraits du règlement sont envoyés à ce serveur
> (et à lui seul). La clé d'API éventuelle est enregistrée en clair dans `config_ia.json` et n'est jamais renvoyée
> à l'interface. Pour un Ollama exposé sur le réseau, préférez un réseau de confiance : Ollama n'a pas
> d'authentification.

## Textes inclus (Guide du Badminton FFBaD, saison 2026-2027)

Source : [Guide du Badminton](https://gdb.ffbad.org) et
[Règles officielles du badminton](https://echange.ffbad.org/index.php/s/MxWt2qiWBgyK4Kq) publiés par la FFBaD.
La liste se modifie dans `reglement_badminton/sources.py`.

**Règles du jeu**

- Règles officielles du badminton (traduction FFBaD des Laws of Badminton BWF)
- 03.00 Règles du jeu (renvois et règles applicables)

**Règlement général des compétitions**

- 03.01 Règlement général des compétitions (RGC)
- 03.01.A01 Invitation à une compétition
- 03.01.A02 Règlement particulier d'une compétition
- 03.01.A03 Convocation à une compétition
- 03.01.A04 Placement des têtes de série et des places vacantes
- 03.01.A05 Distribution des têtes de série et séparation par provenance
- 03.01.A06 Méthode de tirage au sort des tableaux
- 03.01.A07 Durées moyennes indicatives des matches
- 03.01.A08 Terrain Poussins
- 03.01.A09 Définitions des compétitions
- 03.01.A10 Interdiction de conseil aux jeunes joueurs
- 03.01.A12 Formats des tableaux et des compétitions
- 03.01.A13 Logiciels compétition agréés
- 03.01.A14 Rencontres nocturnes

**Règlements sportifs généraux**

- 03.02 Autorisation et homologation des tournois
- 03.04 Intégration des résultats
- 03.06 Règlement du classement des joueurs
- 03.06.A01 Coefficients du calcul du classement
- 03.07 Tenues vestimentaires et publicité
- 03.07.A01 Tenues pour les championnats de France individuels
- 03.08 Publicité sur la surface de jeu
- 03.09 Plateau MiniBad
- 03.10 Rencontre départementale jeunes
- 03.11 Rencontres PromoBad

**Statut des joueurs**

- 02.04 Catégories d'âge
- 02.04.A01 Tableau des catégories d'âge
- 02.02 Statut des joueurs étrangers
- 02.03 Règlement des mutations

**Compétitions fédérales**

- 04.00.A01 Compétitions fédérales individuelles : modalités
- 04.00.A02 Frais d'engagement
- 04.01 Championnats de France : règlement
- 04.01.A01 Championnats de France : règles de sélection
- 04.01.A02 Championnats de France : dispositions de la saison
- 04.02 Championnats de France Jeunes : règlement
- 04.02.A01 Championnats de France Jeunes : dispositions de la saison
- 04.02.A02 Championnats de France Jeunes : règles de sélection
- 04.03 Circuit Élite Jeunes : règlement
- 04.03.A01 Circuit Élite Jeunes : dispositions de la saison
- 04.03.A02 Circuit Élite Jeunes : classement
- 04.04 Brassage d'Accession CEJ (BAC)
- 04.05 Championnats de France Parabadminton : règlement
- 04.05.A01 Championnats de France Parabadminton : dispositions de la saison
- 04.06 Championnats de France Vétérans : règlement
- 04.06.A01 Championnats de France Vétérans : dispositions de la saison
- 04.07 Interclubs nationaux : règlement
- 04.07.A01 Interclubs nationaux : dispositions de la saison
- 04.07.A02 Interclubs nationaux : amendes et pénalités
- 04.07.A04 Interclubs nationaux : déroulement d'une rencontre
- 04.07.A05 Interclubs nationaux : phases finales et barrages
- 04.07.A07 Interclubs nationaux : constitution des poules
- 04.07.A09 Interclubs nationaux : justificatifs d'identité

**Discipline et conduite**

- 07.01 Examen des réclamations et litiges
- 07.01.A01 Droits de consignation
- 07.04 Gestion des cartons et des sanctions
- 07.05 Gestion des forfaits et des sanctions
- 07.06 Règlement cadre des pénalités sportives
- 07.07 Code de conduite des conseillers, entraîneurs et éducateurs
- 07.08 Code de conduite des joueurs
- 07.09 Code de conduite des officiels techniques
- 07.12 Charte et gestion des officiels techniques

> Les réponses sont des aides à la lecture, extraites automatiquement des textes officiels.
> En cas de doute, seul le texte officiel publié par la FFBaD fait foi.

## Organisation du code

```
app.py                         point d'entrée (serveur local + ouverture du navigateur)
telecharger_textes.py          téléchargement / mise à jour des textes
reglement_badminton/
  sources.py                   liste des textes inclus
  telechargement.py            téléchargement des PDF et extraction du texte
  moteur.py                    découpage en articles + moteur de recherche BM25
  chemins.py                   emplacement du dossier de données (choisi, mémorisé)
  reseau.py                    accès HTTPS (certificats du système, proxy d'entreprise)
  ia_locale.py                 réponse rédigée via une API compatible OpenAI (optionnel)
  serveur.py                   serveur HTTP local (bibliothèque standard)
  statique/                    interface (HTML, CSS, JavaScript) ; moteur.js = moteur de la version en ligne
tests/                         tests (moteur de recherche, connexion IA, certificats)
docker-compose.ollama.yml      exemple : Ollama dans Docker
reglement_badminton.spec       fabrication de l'exécutable portable (PyInstaller)
outils/                        site GitHub Pages, archive de release et LISEZMOI des versions portables
.github/workflows/release.yml  release automatique Linux / Windows / macOS à chaque push sur main
.github/workflows/pages.yml    publication de la version en ligne (GitHub Pages)
reglements/                    copie des règlements actuels (PDF + texte extrait)
```
