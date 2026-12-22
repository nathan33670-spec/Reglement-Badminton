// Tests du relais : node --test relais-suggestions/
import { test } from "node:test";
import assert from "node:assert/strict";
import relais, { valider, ticket } from "./worker.js";

const ENV = { DEPOT: "proprio/depot", ORIGINES: "https://exemple.github.io", GITHUB_TOKEN: "jeton-de-test" };
const BON = { type: "Amélioration", titre: "Ajouter les règles para-badminton", description: "Il manque le règlement para-badminton.", delai: 10000 };

function requete(corps, origine = "https://exemple.github.io", methode = "POST") {
  return new Request("https://relais.exemple/", {
    method: methode, headers: { "Content-Type": "application/json", Origin: origine },
    body: methode === "POST" ? JSON.stringify(corps) : undefined,
  });
}

function simulerGitHub(statuts = [201]) {
  const appels = [];
  globalThis.fetch = async (url, options) => {
    appels.push({ url, options, corps: JSON.parse(options.body) });
    const statut = statuts[Math.min(appels.length - 1, statuts.length - 1)];
    return new Response(JSON.stringify({ number: 42, html_url: "https://github.com/proprio/depot/issues/42" }), { status: statut });
  };
  return appels;
}

test("crée un ticket anonyme avec l'étiquette suggestion", async () => {
  const appels = simulerGitHub();
  const r = await relais.fetch(requete(BON), ENV);
  assert.equal(r.status, 201);
  assert.deepEqual(await r.json(), { numero: 42, url: "https://github.com/proprio/depot/issues/42" });
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://exemple.github.io");
  assert.equal(appels[0].url, "https://api.github.com/repos/proprio/depot/issues");
  assert.equal(appels[0].options.headers.Authorization, "Bearer jeton-de-test");
  assert.deepEqual(appels[0].corps.labels, ["suggestion"]);
  assert.equal(appels[0].corps.title, "[Suggestion] Ajouter les règles para-badminton");
});

test("réessaie sans étiquette si GitHub la refuse", async () => {
  const appels = simulerGitHub([422, 201]);
  const r = await relais.fetch(requete(BON), ENV);
  assert.equal(r.status, 201);
  assert.equal(appels.length, 2);
  assert.equal(appels[1].corps.labels, undefined);
});

test("refuse les autres sites, accepte l'application portable", async () => {
  simulerGitHub();
  assert.equal((await relais.fetch(requete(BON, "https://pirate.exemple"), ENV)).status, 403);
  assert.equal((await relais.fetch(requete(BON, "http://127.0.0.1:8765"), ENV)).status, 201);
  const preflight = await relais.fetch(requete(null, "http://localhost:8766", "OPTIONS"), ENV);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), "http://localhost:8766");
});

test("valide les champs et écarte les robots sans créer de ticket", async () => {
  const appels = simulerGitHub();
  assert.match(valider({ ...BON, titre: "abc" }).erreur, /titre trop court/);
  assert.match(valider({ ...BON, description: "x".repeat(7000) }).erreur, /description trop long/);
  assert.equal(valider({ ...BON, type: "<script>" }).suggestion.type, "Autre");
  const r1 = await relais.fetch(requete({ ...BON, site: "http://spam" }), ENV);
  const r2 = await relais.fetch(requete({ ...BON, delai: 500 }), ENV);
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  assert.equal(appels.length, 0);
});

test("neutralise les mentions et références", () => {
  const t = ticket(valider({ ...BON, titre: "Pour @quelquun voir #12", description: "cc @org/equipe et #3 svp" }).suggestion);
  assert.ok(!/@[a-z]/.test(t.title + t.body));
  assert.ok(!/#\d/.test(t.title + t.body));
});

test("limite de débit facultative", async () => {
  simulerGitHub();
  const env = { ...ENV, LIMITEUR: { limit: async () => ({ success: false }) } };
  assert.equal((await relais.fetch(requete(BON), env)).status, 429);
});

// ---------- relais de l'IA ----------

function simulerIA() {
  const appels = [];
  globalThis.fetch = async (url, options) => {
    appels.push({ url, options });
    return new Response(JSON.stringify({ data: [{ id: "models/gemini-2.5-flash" }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  return appels;
}
const appelIA = (chemin, { methode = "GET", cle = null, origine = "https://exemple.github.io", corps } = {}) => new Request(`https://relais.exemple${chemin}`, {
  method: methode, headers: { Origin: origine, "Content-Type": "application/json", ...(cle ? { Authorization: `Bearer ${cle}` } : {}) },
  body: corps,
});

test("relaie les appels à Gemini avec la clé de l'utilisateur", async () => {
  const appels = simulerIA();
  const r = await relais.fetch(appelIA("/ia/gemini/models", { cle: "AIza-utilisateur" }), ENV);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://exemple.github.io");
  assert.equal(appels[0].url, "https://generativelanguage.googleapis.com/v1beta/openai/models");
  assert.equal(appels[0].options.headers.Authorization, "Bearer AIza-utilisateur");
  const chat = await relais.fetch(appelIA("/ia/mistral/chat/completions", { methode: "POST", cle: "m", corps: '{"model":"x"}' }), ENV);
  assert.equal(chat.status, 200);
  assert.equal(appels[1].url, "https://api.mistral.ai/v1/chat/completions");
  assert.equal(appels[1].options.body, '{"model":"x"}');
});

test("clé Gemini du relais quand l'utilisateur n'en a pas", async () => {
  const appels = simulerIA();
  assert.equal((await relais.fetch(appelIA("/ia/gemini/models"), ENV)).status, 401);       // ni clé utilisateur, ni clé relais
  assert.equal(appels.length, 0);
  const env = { ...ENV, GEMINI_API_KEY: "AIza-relais" };
  assert.equal((await relais.fetch(appelIA("/ia/gemini/models"), env)).status, 200);
  assert.equal(appels[0].options.headers.Authorization, "Bearer AIza-relais");
  assert.equal((await relais.fetch(appelIA("/ia/openai/models"), env)).status, 401);       // clé relais : Gemini seulement
  const etat = await (await relais.fetch(appelIA("/etat"), env)).json();
  assert.deepEqual(etat.cleServeur, ["gemini"]);
  assert.ok(!JSON.stringify(etat).includes("AIza"));
});

test("routes et méthodes limitées, origines contrôlées", async () => {
  const appels = simulerIA();
  assert.equal((await relais.fetch(appelIA("/ia/pirate/models", { cle: "k" }), ENV)).status, 404);
  assert.equal((await relais.fetch(appelIA("/ia/gemini/files", { cle: "k" }), ENV)).status, 404);
  assert.equal((await relais.fetch(appelIA("/ia/gemini/models", { methode: "POST", cle: "k", corps: "{}" }), ENV)).status, 405);
  assert.equal((await relais.fetch(appelIA("/ia/gemini/models", { cle: "k", origine: "https://pirate.exemple" }), ENV)).status, 403);
  assert.equal(appels.length, 0);
  const limite = { ...ENV, LIMITEUR_IA: { limit: async () => ({ success: false }) } };
  assert.equal((await relais.fetch(appelIA("/ia/gemini/models", { cle: "k" }), limite)).status, 429);
});
