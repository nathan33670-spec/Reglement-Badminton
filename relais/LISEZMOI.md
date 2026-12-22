# Relais en ligne (suggestions anonymes + IA)

Petit service gratuit (Cloudflare Worker) qui rend deux services à l'application :

1. **IA sans passer par le réseau de l'utilisateur.** Le navigateur ne contacte que le relais, qui appelle
   Gemini, OpenAI ou Mistral. Utile derrière un **proxy d'entreprise** qui bloque les services d'IA
   (`generativelanguage.googleapis.com`…). Si le relais a sa propre clé Gemini, **les utilisateurs n'ont
   aucune clé à saisir**.
2. **Suggestions anonymes** : le bouton « 💡 Suggérer une amélioration » crée le ticket (issue) GitHub avec le
   jeton du relais ; l'utilisateur n'a besoin d'aucun compte.

> Un jeton GitHub ou une clé d'API ne peut pas être mis dans la page web (il serait public) : d'où ce relais.

Sans relais : l'IA est appelée directement depuis le navigateur (bloquée sur certains réseaux) et le bouton de
suggestion ouvre un ticket GitHub prérempli (compte GitHub nécessaire).

## Déploiement (≈ 10 minutes, une seule fois)

1. **Compte Cloudflare** gratuit : <https://dash.cloudflare.com/sign-up>.
2. Dans ce dossier :
   ```bash
   npx wrangler login
   npx wrangler deploy          # affiche l'adresse : https://relais-badminton.<compte>.workers.dev
   ```
3. **Clé Gemini du relais** (facultatif, recommandé) : créez une clé sur <https://aistudio.google.com/apikey>
   (« Create API key », elle commence par `AIza`), puis :
   ```bash
   npx wrangler secret put GEMINI_API_KEY     # collez la clé
   ```
   Les utilisateurs peuvent toujours saisir leur propre clé : elle est alors utilisée à la place.
   Avec une clé gratuite, Google peut utiliser les contenus envoyés pour améliorer ses services.
4. **Suggestions anonymes** (facultatif) : jeton GitHub « fine-grained » sur
   <https://github.com/settings/personal-access-tokens/new> — *Repository access* : uniquement ce dépôt ;
   *Permissions* : **Issues : Read and write** (rien d'autre) — puis :
   ```bash
   npx wrangler secret put GITHUB_TOKEN
   ```
5. **Brancher l'application** : dans le dépôt GitHub, *Settings › Secrets and variables › Actions › Variables*
   › **New repository variable** : `URL_RELAIS` = l'adresse affichée à l'étape 2.
   Le prochain push sur `main` republie le site et la release avec le relais.

Si le site GitHub Pages a une autre adresse, modifiez `ORIGINES` dans `wrangler.toml`.

Vérification : dans l'application, « ⚙ Réglages IA » › Google Gemini : la case « passer par le relais en ligne »
apparaît, cochée, et la clé devient facultative si l'étape 3 a été faite.

## Protections

- seules les origines autorisées (site GitHub Pages, application portable sur `127.0.0.1`/`localhost`) peuvent
  l'appeler depuis un navigateur ;
- IA : uniquement `/models` et `/chat/completions` de Gemini, OpenAI et Mistral ; 30 appels par minute et par
  adresse ; la clé Gemini du relais ne sert qu'à Gemini ; rien n'est enregistré ni journalisé ;
- suggestions : 5 par minute et par adresse, champ piège et délai minimal contre les robots, longueurs limitées,
  `@mentions` et références `#123` neutralisées, étiquette `suggestion`.

Le relais est lui-même un site (`*.workers.dev`) : un réseau très filtrant peut aussi le bloquer. Dans ce cas,
demandez au service informatique d'autoriser son adresse, ou utilisez un nom de domaine personnalisé.

Pour couper le relais : `npx wrangler delete`, ou révoquez la clé et le jeton.

## Tests

```bash
node --test relais/
```
