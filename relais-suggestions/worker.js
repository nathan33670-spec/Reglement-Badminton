/* Relais des suggestions anonymes : reçoit le formulaire « Suggérer une amélioration »
 * et crée le ticket (issue) GitHub avec un jeton gardé secret côté serveur.
 *
 * Variables (wrangler.toml / tableau de bord Cloudflare) :
 *   DEPOT          propriétaire/dépôt, ex. nathan33670-spec/Reglement-Badminton
 *   ORIGINES       origines autorisées, séparées par des virgules (le site GitHub Pages) ;
 *                  l'application portable (http://127.0.0.1:port, http://localhost:port) l'est toujours
 *   GITHUB_TOKEN   (secret) jeton « fine-grained » limité à ce dépôt, permission Issues : lecture/écriture
 *   LIMITEUR       (facultatif) liaison « rate limiting » de Cloudflare
 *
 * Aucune donnée sur l'auteur (IP, navigateur…) n'est écrite dans le ticket.
 */

const TYPES = ["Amélioration", "Réponse incorrecte ou incomplète", "Texte réglementaire manquant ou obsolète", "Problème technique", "Autre"];
const LIMITES = { titre: [5, 120], description: [10, 6000] };

function origineAutorisee(origine, env) {
  if (!origine) return false;
  if (/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origine)) return true;
  return (env.ORIGINES || "").split(",").map((o) => o.trim()).filter(Boolean).includes(origine);
}

function reponse(corps, statut, origine) {
  const entetes = { "Content-Type": "application/json; charset=utf-8", Vary: "Origin" };
  if (origine) {
    entetes["Access-Control-Allow-Origin"] = origine;
    entetes["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    entetes["Access-Control-Allow-Headers"] = "Content-Type";
    entetes["Access-Control-Max-Age"] = "86400";
  }
  return new Response(corps === null ? null : JSON.stringify(corps), { status: statut, headers: entetes });
}

/** Rend le texte inoffensif : pas de mention (@pseudo) ni de référence croisée qui notifieraient quelqu'un. */
function neutraliser(texte) {
  return texte
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/@(?=[A-Za-z0-9-])/g, "@​")
    .replace(/(^|\s)#(?=\d)/g, "$1#​");
}

export function valider(donnees) {
  if (!donnees || typeof donnees !== "object") return { erreur: "requête invalide" };
  if (donnees.site) return { robot: true };                                  // champ piège rempli
  if (typeof donnees.delai === "number" && donnees.delai < 3000) return { robot: true }; // formulaire rempli trop vite
  const texte = (v) => (typeof v === "string" ? v.trim() : "");
  const s = {
    type: TYPES.includes(donnees.type) ? donnees.type : "Autre",
    titre: texte(donnees.titre).replace(/\s+/g, " "),
    description: texte(donnees.description),
    version: texte(donnees.version).slice(0, 40),
    saison: texte(donnees.saison).slice(0, 20),
  };
  for (const [champ, [min, max]] of Object.entries(LIMITES)) {
    if (s[champ].length < min) return { erreur: `${champ} trop court (${min} caractères minimum)` };
    if (s[champ].length > max) return { erreur: `${champ} trop long (${max} caractères maximum)` };
  }
  return { suggestion: s };
}

export function ticket(s) {
  return {
    title: `[Suggestion] ${neutraliser(s.titre)}`,
    body: `**Type :** ${s.type}\n**Version :** ${neutraliser(s.version) || "?"}${s.saison ? ` (saison ${neutraliser(s.saison)})` : ""}\n\n` +
      `${neutraliser(s.description)}\n\n---\n_Suggestion anonyme envoyée depuis le bouton « Suggérer une amélioration » de l'application._`,
  };
}

async function creerTicket(env, contenu, etiquettes) {
  return fetch(`https://api.github.com/repos/${env.DEPOT}/issues`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "relais-suggestions",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(etiquettes ? { ...contenu, labels: etiquettes } : contenu),
  });
}

export default {
  async fetch(requete, env) {
    const origine = requete.headers.get("Origin");
    const autorisee = origineAutorisee(origine, env);
    if (requete.method === "OPTIONS") return reponse(null, autorisee ? 204 : 403, autorisee ? origine : null);
    if (requete.method !== "POST") return reponse({ erreur: "POST attendu" }, 405);
    if (!autorisee) return reponse({ erreur: "origine non autorisée" }, 403);
    if (!env.GITHUB_TOKEN || !env.DEPOT) return reponse({ erreur: "relais non configuré" }, 500, origine);

    if (env.LIMITEUR) {
      const cle = requete.headers.get("CF-Connecting-IP") || "inconnu"; // sert au comptage, jamais enregistrée
      const { success } = await env.LIMITEUR.limit({ key: cle });
      if (!success) return reponse({ erreur: "trop de suggestions envoyées, réessayez plus tard" }, 429, origine);
    }
    if (Number(requete.headers.get("Content-Length") || 0) > 20000) return reponse({ erreur: "message trop long" }, 413, origine);

    let donnees;
    try { donnees = JSON.parse(await requete.text()); } catch (e) { return reponse({ erreur: "JSON invalide" }, 400, origine); }
    const v = valider(donnees);
    if (v.robot) return reponse({ numero: 0, url: `https://github.com/${env.DEPOT}/issues` }, 200, origine);
    if (v.erreur) return reponse({ erreur: v.erreur }, 400, origine);

    const contenu = ticket(v.suggestion);
    let r = await creerTicket(env, contenu, ["suggestion"]);
    if (r.status === 403 || r.status === 422) r = await creerTicket(env, contenu, null); // étiquette absente ou interdite
    if (!r.ok) return reponse({ erreur: `GitHub a refusé le ticket (HTTP ${r.status})` }, 502, origine);
    const cree = await r.json();
    return reponse({ numero: cree.number, url: cree.html_url }, 201, origine);
  },
};
