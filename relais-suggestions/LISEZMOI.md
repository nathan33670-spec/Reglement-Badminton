# Relais des suggestions anonymes

Le bouton **💡 Suggérer une amélioration** de l'application envoie le formulaire à
ce petit service (Cloudflare Worker, offre gratuite), qui crée le ticket (issue)
sur GitHub **avec son propre jeton** : l'utilisateur n'a besoin d'aucun compte et
rien ne l'identifie dans le ticket.

> Un jeton GitHub ne peut pas être mis dans la page web (il serait public et
> révoqué automatiquement par GitHub) : d'où ce relais.

Tant que le relais n'est pas déployé, le bouton ouvre un ticket GitHub
**prérempli**, que l'utilisateur publie avec son compte (non anonyme).

## Déploiement (≈ 10 minutes, une seule fois)

1. **Jeton GitHub** : <https://github.com/settings/personal-access-tokens/new>
   (« Fine-grained token ») — *Repository access* : uniquement ce dépôt ;
   *Permissions* : **Issues : Read and write** (rien d'autre). Copiez le jeton.
2. **Compte Cloudflare** gratuit : <https://dash.cloudflare.com/sign-up>.
3. Dans ce dossier :
   ```bash
   npx wrangler login
   npx wrangler secret put GITHUB_TOKEN     # collez le jeton
   npx wrangler deploy                      # affiche l'adresse : https://relais-suggestions-badminton.<compte>.workers.dev
   ```
   Si le site GitHub Pages a une autre adresse, modifiez `ORIGINES` dans `wrangler.toml`.
4. **Brancher l'application** : dans le dépôt GitHub, *Settings › Secrets and
   variables › Actions › Variables* › **New repository variable** :
   `URL_RELAIS_SUGGESTIONS` = l'adresse affichée à l'étape 3.
   Le prochain push sur `main` republie le site et la release avec le relais.

Test rapide : ouvrez le site, cliquez sur « Suggérer une amélioration » : le texte
indique « publiée anonymement » quand le relais est branché.

## Protections

- seules les origines autorisées (site GitHub Pages, application portable sur
  `127.0.0.1`/`localhost`) peuvent l'appeler depuis un navigateur ;
- 5 suggestions par minute et par adresse (comptage en mémoire, aucune adresse
  n'est enregistrée ni écrite dans le ticket) ;
- champ piège et délai minimal contre les robots, longueurs limitées ;
- les `@mentions` et références `#123` sont neutralisées ;
- étiquette `suggestion` ajoutée (ignorée si elle n'existe pas).

Pour couper le relais : `npx wrangler delete`, ou révoquez le jeton GitHub.

## Tests

```bash
node --test relais-suggestions/
```
