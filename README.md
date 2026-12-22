# Assistant juge-arbitre — règlements des compétitions de badminton (FFBaD)

Application pour **trouver en direct, pendant une compétition**, la règle applicable à une situation
(retard à l'appel, blessure, conseiller, cartons, let, tenue, forfait…) dans les règlements officiels FFBaD, avec
ses références. Elle existe en **version en ligne** (rien à installer, utilisable hors ligne une fois ouverte) et en
**application portable** (textes toujours à jour).

- **Onglet « Question en direct »** : décrivez la situation en français. Par défaut, c'est un **moteur de
  recherche** (sans IA, sans réseau) : il trouve les passages pertinents (article, numéro de règle, page) et les
  phrases clés, avec des liens vers le texte complet et le PDF officiel.
  - **Indice de confiance** (ex. « 82 % · élevée ») : part des notions de la question retrouvées dans le meilleur
    passage (les mots rares comptent davantage) et force de la correspondance ; plafonné à 95 %.
  - **Synonymes et fautes de frappe** : « bandana », « serre-tête » ou « bande sportive » trouvent le *bandeau
    sportif* du règlement, « volnat » est corrigé en *volant* (voir [Synonymes](#synonymes)).
  - **Réponse par l'IA** (facultatif, à cocher) : une IA rédige une réponse courte au format *Réponse / Références /
    À vérifier / Confiance*, **uniquement à partir des extraits trouvés** ; chaque renvoi `[n]` est cliquable et ouvre
    le passage cité. Le pourcentage de confiance de l'IA est sa propre estimation : indicatif.
  - **Recherche assistée** (facultatif) : l'IA reformule d'abord la question avec le vocabulaire des règlements
    (ex. « joueur pas là » → *retard appel forfait*), ce qui trouve de meilleurs passages.
  - **Situations fréquentes** en un clic, **dernières questions** mémorisées, touche <kbd>/</kbd> pour revenir à
    la question ; interface adaptée au téléphone.
- **Onglet « Consulter le règlement »** : lecture du texte intégral, recherche dans tous les textes ou dans le texte
  ouvert (sans tenir compte des accents ni des majuscules, option « mot entier »), navigation d'une occurrence à
  l'autre (▲ ▼ ou Entrée / Maj+Entrée).
- **Onglet « Échéancier »** : vérifie qu'une compétition individuelle tient dans le temps et respecte le RGC.
  - Saisie : 1 à 4 jours (horaires, nombre de terrains, veille de jour férié), niveau (durées moyennes de l'annexe 7,
    modifiables), temps de repos, marges ; puis **autant de séries que nécessaire** : discipline, nombre d'inscrits,
    format (*élimination directe*, *poule unique*, *poules + élimination directe* avec taille des poules et
    **1 ou 2 sortants**), jour(s) de jeu.
  - Contrôles du RGC, avec lien vers l'article : minimums (8 en élimination directe, 6 en poules, 3 en poule unique),
    poules de 3 à 6 d'écart 1 au plus et 10 poules au plus, poule unique jusqu'à 7, élimination directe obligatoire
    dès 33 (annexe 12), 1 ou 2 sortants, tableau final complet (avec propositions de formats), repos de 20 à 30 min,
    pas de match avant 8 h ni après 23 h, fin à 19 h ou 21 h le dernier jour sauf veille de jour férié, 8 matchs au
    plus par joueur et par jour (aussi en cumul simple + double + mixte).
  - **Propositions** : « 📅 Répartir les séries sur les jours » (journées équilibrées, chaque série tient dans sa
    journée, disciplines d'un même joueur réparties), « ✨ Proposer un échéancier » (jours + formats conformes au RGC,
    au plus près de la saisie, calculé hors ligne par l'application) et « 🤖 Proposer avec l'IA » (l'IA configurée
    propose, l'application vérifie). Chaque proposition est comparée à la saisie (fin, attente, RGC) avant d'être appliquée.
  - **Attente des joueurs** : la programmation enchaîne les séries commencées et sert d'abord les joueurs qui attendent
    depuis le plus longtemps ; attente moyenne et maximale affichées, avec un objectif réglable (2 h par défaut).
  - Tous les matchs sont placés sur les terrains (repos respecté, séries qui avancent tour par tour) : verdict
    « ça passe / ça ne passe pas », heure de fin par jour et par série, **échéancier indicatif** (début de chaque
    tour), détail match par match (heure, terrain, rencontre), imprimable, et diagramme d'occupation des terrains.
    La saisie est conservée dans le navigateur.
- **Onglet « Textes inclus »** : la liste des textes, avec un lien vers la source officielle.
- **💡 Suggérer une amélioration** : un formulaire qui crée un ticket (issue) sur GitHub — anonyme, sans compte,
  si le [relais en ligne](relais/LISEZMOI.md) est déployé.

> Aide à la décision : la réponse ne remplace ni le texte officiel ni le règlement particulier de la compétition.

## Version en ligne (GitHub Pages)

**https://nathan33670-spec.github.io/Reglement-Badminton/** : la même interface (questions, consultation, recherche),
sans rien installer, sur ordinateur, tablette ou téléphone. La recherche se fait dans le navigateur.

- **Installable et hors ligne** : une fois la page ouverte, elle fonctionne sans réseau (gymnase sans 4G) ;
  « Installer l'application » / « Ajouter à l'écran d'accueil » la place comme une application.
- **IA directement depuis le navigateur** : ⚙ Réglages IA › *Google Gemini* (clé gratuite sur
  [Google AI Studio](https://aistudio.google.com/apikey)), *Mistral AI*, *OpenAI* ou un serveur compatible OpenAI.
  La clé reste **dans ce navigateur** (stockage local) et n'est envoyée qu'au fournisseur choisi.
  **Derrière un proxy d'entreprise** qui bloque les services d'IA : avec le [relais en ligne](relais/LISEZMOI.md),
  le navigateur ne contacte que le relais (et aucune clé n'est nécessaire si le relais a sa clé Gemini). Un Ollama local
  est aussi utilisable s'il autorise le site : `OLLAMA_ORIGINS=https://nathan33670-spec.github.io ollama serve`.

- Les textes sont la copie du dossier [`reglements/`](reglements/) du dépôt : ils **ne se mettent pas à jour**
  automatiquement (la date de la copie est affichée en haut de la page).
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

## Confidentialité

- L'interface est une page web servie par un petit serveur Python qui n'écoute **que sur votre ordinateur** (127.0.0.1).
- Sans IA en ligne, aucune question n'est envoyée sur Internet : la recherche (algorithme BM25 avec normalisation
  du français et synonymes du badminton) tourne en local.
- Internet n'est utilisé **qu'une fois**, au premier lancement, pour télécharger les PDF officiels depuis le site de
  la FFBaD. Ensuite l'application fonctionne hors ligne.
- **Option IA** : un modèle de langage (local avec Ollama, ou en ligne : Gemini, Mistral, OpenAI…) peut rédiger une
  réponse à partir des extraits trouvés, en citant ses sources. Avec une IA en ligne, la question et les extraits
  sont envoyés à ce fournisseur : n'y mettez pas de données personnelles (noms de joueurs, licences).
  Sans IA, l'application fonctionne normalement. Voir [Réponse rédigée par une IA](#réponse-rédigée-par-une-ia-optionnel).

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
python app.py --ia-fournisseur gemini --ia-cle VOTRE_CLE     # IA Google Gemini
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

Tous les fournisseurs sont appelés par l'**API compatible OpenAI** (`/models`, `/chat/completions`). Bouton
**⚙ Réglages IA** › choisissez le fournisseur › clé ou adresse › « Enregistrer et tester ». Chaque fournisseur
garde ses propres réglages : on peut passer de l'un à l'autre sans tout ressaisir.

| Fournisseur | Clé | Remarques |
|---|---|---|
| **Ollama / IA locale** | non | sur cet ordinateur, dans Docker ou sur une machine du réseau ; rien ne sort du réseau |
| **Google Gemini** | [gratuite](https://aistudio.google.com/apikey) | modèle conseillé : `gemini-2.5-flash` (choisi automatiquement). Avec une clé gratuite, Google peut utiliser les contenus envoyés |
| **Mistral AI** | [oui](https://console.mistral.ai/api-keys) | entreprise française, offre gratuite |
| **OpenAI** | [payante](https://platform.openai.com/api-keys) | distincte de l'abonnement ChatGPT |
| **Autre** | selon serveur | LM Studio, vLLM, LocalAI, OpenRouter… (adresse en `/v1`) |

La liste des fournisseurs et les consignes données à l'IA sont dans
[`reglement_badminton/statique/ia_config.json`](reglement_badminton/statique/ia_config.json), commun à
l'application et à la version en ligne.

### Ollama dans Docker

```bash
docker compose -f docker-compose.ollama.yml up -d                       # sur la machine Docker
docker compose -f docker-compose.ollama.yml exec ollama ollama pull mistral
```

(ou : `docker run -d --name ollama -p 11434:11434 -v ollama:/root/.ollama ollama/ollama`,
puis `docker exec ollama ollama pull mistral`)

### Réglages dans l'application portable

Au choix, du plus prioritaire au moins prioritaire :

1. **En ligne de commande** : `python app.py --ia-fournisseur gemini --ia-cle VOTRE_CLE`, ou
   `python app.py --ia-url http://192.168.1.20:11434/v1 --ia-modele mistral` (Ollama distant) ;
2. **Dans l'application** : bouton **⚙ Réglages IA**. Les réglages sont conservés dans `config_ia.json`
   (dossier de données, non versionné) ;
3. **Variables d'environnement** : `REGLEMENT_IA_FOURNISSEUR` ; `GEMINI_API_KEY` (ou `GOOGLE_API_KEY`) pour Gemini ;
   `REGLEMENT_IA_URL`, `REGLEMENT_IA_CLE`, `REGLEMENT_IA_MODELE` pour Ollama / IA locale.

L'adresse d'un serveur local peut s'écrire `192.168.1.20:11434`, `http://serveur-docker:11434` ou avec `/v1` :
le suffixe `/v1` est ajouté s'il manque. Le modèle choisi dans la liste devient le modèle par défaut.

> **Clés d'API** : dans l'application portable, elles sont enregistrées en clair dans `config_ia.json` et ne sont
> jamais renvoyées à l'interface ; dans la version en ligne, elles restent dans le stockage local du navigateur.
> Sur un ordinateur partagé, cochez « effacer la clé enregistrée » après usage. Pour un Ollama exposé sur le réseau,
> préférez un réseau de confiance : Ollama n'a pas d'authentification.

## Synonymes

Le moteur utilise un dictionnaire de synonymes du badminton et de l'arbitrage :
[`reglement_badminton/statique/synonymes.json`](reglement_badminton/statique/synonymes.json), commun à
l'application et à la version en ligne.

- **`groupes`** : expressions équivalentes, dans les deux sens (`["bandeau", "bandana", "bande sportive", "serre-tête"]`) ;
- **`associations`** : une expression ajoute des mots-clés, dans un seul sens (`"retard": "appel terrain forfait"`).

Majuscules, accents, pluriels et tirets sont ignorés ; une expression de plusieurs mots n'est reconnue que si ses mots
se suivent (« bande sportive » ne mélange pas avec la « bande blanche » du filet). Les synonymes pèsent moins que les
mots de la question. Un mot absent des textes est rapproché du mot le plus proche (faute de frappe).

**Ajouter vos synonymes** : dans l'application portable, créez `synonymes.json` (même format) dans le dossier de
données ; il s'ajoute au dictionnaire au lancement. Pour en faire profiter tout le monde, proposez-les avec
« 💡 Suggérer une amélioration ».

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
  ia.py                        IA via l'API compatible OpenAI (Ollama, Gemini, Mistral, OpenAI…)
  serveur.py                   serveur HTTP local (bibliothèque standard)
  statique/                    interface (HTML, CSS, JavaScript) ; ia_config.json = fournisseurs et consignes ;
                               moteur.js et ia.js = moteur et IA de la version en ligne ; pwa/ = hors ligne ;
                               echeancier.js (calcul) et echeancier_vue.js (onglet Échéancier)
tests/                         tests (moteur de recherche, connexion IA, certificats, site, relais, échéancier)
relais/                        relais en ligne : IA sans passer par le réseau de l'utilisateur, suggestions anonymes
docker-compose.ollama.yml      exemple : Ollama dans Docker
reglement_badminton.spec       fabrication de l'exécutable portable (PyInstaller)
outils/                        site GitHub Pages, archive de release et LISEZMOI des versions portables
.github/workflows/release.yml  release automatique Linux / Windows / macOS à chaque push sur main
.github/workflows/pages.yml    publication de la version en ligne (GitHub Pages)
reglements/                    copie des règlements actuels (PDF + texte extrait)
```
