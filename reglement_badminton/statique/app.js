"use strict";

/* =========================================================================
   Outils
   ========================================================================= */

const $ = (sel) => document.querySelector(sel);
const echapper = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Minuscules, sans accents, même longueur que la chaîne d'origine (les indices restent valides). */
function plier(texte) {
  let r = "";
  for (const c of texte) {
    if (c === "\n" || c === "\t") { r += " "; continue; }
    const p = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    r += p.length === c.length ? p : c.toLowerCase().slice(0, c.length);
  }
  return r;
}
/** Texte échappé dont les adresses https:// deviennent des liens. */
const lier = (texte) => echapper(texte).replace(/https:\/\/[^\s<"'—]+[^\s<"'—.,;:)]/g,
  (u) => `<a class="lien" href="${u}" target="_blank" rel="noopener">${u}</a>`);
const estLettre = (c) => !!c && /[\p{L}\p{N}]/u.test(c);

/** Encadre de <mark> les intervalles [debut, fin[ d'un texte. */
function surligner(texte, intervalles, attributs = () => "") {
  if (!intervalles.length) return echapper(texte);
  let html = "", pos = 0;
  for (const [debut, fin, i] of intervalles) {
    if (debut < pos) continue;
    html += echapper(texte.slice(pos, debut)) + `<mark${attributs(i)}>` + echapper(texte.slice(debut, fin)) + "</mark>";
    pos = fin;
  }
  return html + echapper(texte.slice(pos));
}

const etat = {
  infos: null,
  corpus: null,          // documents complets (chargés à la demande)
  docs: new Map(),       // id -> document
  docCourant: null,
  occurrences: [],       // résultats de recherche dans le règlement
  occurrenceActive: -1,
  ia: null,              // réglages publics de l'IA (sans les clés)
  passagesIA: [],        // extraits fournis à l'IA pour la dernière réponse
  derniere: null,        // dernière question posée (et réponse de l'IA)
};

/* =========================================================================
   Onglets
   ========================================================================= */

function afficherOnglet(nom) {
  document.querySelectorAll(".onglet").forEach((b) => {
    const actif = b.dataset.onglet === nom;
    b.classList.toggle("actif", actif);
    b.setAttribute("aria-selected", actif);
  });
  document.querySelectorAll(".panneau").forEach((p) => (p.hidden = p.id !== nom));
  if (nom === "reglement") chargerCorpus();
}
document.querySelectorAll(".onglet").forEach((b) => b.addEventListener("click", () => afficherOnglet(b.dataset.onglet)));

/* =========================================================================
   Accès aux données : serveur Python (application) ou fichiers statiques
   (version en ligne GitHub Pages, textes figés, moteur dans moteur.js)
   ========================================================================= */

const STATIQUE = !!window.MODE_STATIQUE;
const CONFIG_APP = window.CONFIG_APP || { depot: "nathan33670-spec/Reglement-Badminton", relais: "" };
const URL_RELEASES = `https://github.com/${CONFIG_APP.depot}/releases/latest`;
let moteurStatique = null;

const envoyerJSON = (url, corps) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });

const api = {
  async infos() {
    if (!STATIQUE) return (await fetch("api/infos")).json();
    const index = await (await fetch("donnees/index.json")).json();
    moteurStatique = window.creerMoteur(index);
    return { saison: index.saison, source: index.source, documents: index.documents, date_textes: index.date_textes, version: index.version };
  },
  async question(question, docs, nombre) {
    if (STATIQUE) return moteurStatique.interroger(question, nombre, docs);
    const url = `api/question?q=${encodeURIComponent(question)}&n=${nombre}` + (docs.length ? `&docs=${encodeURIComponent(docs.join(","))}` : "");
    return (await fetch(url)).json();
  },
  corpus: () => fetch(STATIQUE ? "donnees/corpus.json" : "api/corpus").then((r) => r.json()),
};

/** IA : par le serveur Python (application), ou directement depuis le navigateur (version en ligne, ia.js). */
let promesseIANavigateur = null;
function iaNavigateur() {
  if (!promesseIANavigateur) {
    promesseIANavigateur = fetch("statique/ia_config.json").then((r) => r.json())
      .then((config) => window.creerIA(config, moteurStatique));
  }
  return promesseIANavigateur;
}

const apiIA = {
  async etat(tester = false) {
    if (STATIQUE) return (await iaNavigateur()).etat(tester);
    if (!tester) return (await fetch("api/ia/config")).json();
    return (await envoyerJSON("api/ia/config", { tester: true })).json();
  },
  async modifier(reglages) {
    if (STATIQUE) return (await iaNavigateur()).modifier(reglages);
    const r = await (await envoyerJSON("api/ia/config", reglages)).json();
    if (!r.actif) throw new Error(r.erreur || "réglages refusés");
    return r;
  },
  async echeancier(message) {
    if (STATIQUE) return (await iaNavigateur()).proposerEcheancier(message);
    const r = await (await envoyerJSON("api/ia/echeancier", { message, modele: $("#modele-ia").value })).json();
    if (r.erreur) throw new Error(r.erreur);
    return r;
  },
  async repondre(question, docs, rechercheIA, modele) {
    if (STATIQUE) return (await iaNavigateur()).repondre(question, docs, rechercheIA);
    const r = await (await envoyerJSON("api/ia", { question, docs, modele, recherche_ia: rechercheIA })).json();
    if (r.erreur) throw new Error(r.erreur);
    return r;
  },
};

/* ---------- préférences et historique (conservés dans ce navigateur) ---------- */

const stockage = {
  lire(cle, defaut) {
    try { return JSON.parse(localStorage.getItem(`reglement-badminton-${cle}`)) ?? defaut; } catch (e) { return defaut; }
  },
  ecrire(cle, valeur) {
    try { localStorage.setItem(`reglement-badminton-${cle}`, JSON.stringify(valeur)); } catch (e) { /* navigation privée */ }
  },
};
const preferences = { ia: false, rechercheIA: false, ...stockage.lire("preferences", {}) };

/* =========================================================================
   Démarrage
   ========================================================================= */

const SITUATIONS = [
  ["Retard à l'appel", "Un joueur ne se présente pas sur le terrain après l'appel de son match : quel délai et quelle sanction ?"],
  ["Blessure en match", "Un joueur se blesse pendant le match : combien de temps peut-il recevoir des soins et quand doit-il abandonner ?"],
  ["Conseiller pendant l'échange", "Un conseiller donne des consignes pendant l'échange : est-ce autorisé et que faire ?"],
  ["Cartons", "Quelle est la différence entre carton jaune, rouge et noir, et qui peut les donner ?"],
  ["Volant au plafond", "Le volant touche le plafond ou une structure du gymnase : faute ou let ?"],
  ["Hauteur de service", "À quelle hauteur doit être frappé le volant au service et quand y a-t-il faute de service ?"],
  ["Intervalles", "Combien de temps durent l'intervalle à 11 points et la pause entre les sets ?"],
  ["Forfait après tirage", "Un joueur déclare forfait après le tirage au sort : quelles conséquences et quel justificatif ?"],
  ["Tenue non conforme", "Un joueur a une tenue non conforme (couleur, publicité, nom) : que doit faire le juge-arbitre ?"],
  ["Changement de volant", "Un joueur demande de changer de volant : qui décide et dans quels cas ?"],
  ["Volant dans le filet au service", "Au service, le volant touche le filet puis passe : y a-t-il let ?"],
  ["Surclassement", "Un joueur peut-il jouer dans une catégorie d'âge supérieure (surclassement) en tournoi ?"],
];

async function demarrer() {
  etat.infos = await api.infos();
  const { saison, documents } = etat.infos;
  $("#sous-titre").textContent = STATIQUE
    ? `Règlements FFBaD ${saison} · ${documents.length} textes · version en ligne (textes du ${new Date(etat.infos.date_textes).toLocaleDateString("fr-FR")})`
    : `Règlements FFBaD ${saison} · ${documents.length} textes · application${etat.infos.version && etat.infos.version !== "dev" ? " v" + etat.infos.version : ""}`;
  if (STATIQUE) {
    $("#bandeau-statique").hidden = false;
    $("#bandeau-statique").innerHTML = `Version en ligne : textes du <strong>${echapper(new Date(etat.infos.date_textes).toLocaleDateString("fr-FR"))}</strong>
      (pas de mise à jour automatique). La recherche se fait dans votre navigateur ; l'IA (Gemini, Mistral, OpenAI…) s'active dans « Réglages IA ».
      Textes toujours à jour : <a class="lien" href="${URL_RELEASES}" target="_blank" rel="noopener">application portable</a>.`;
  }

  const categories = [...new Set(documents.map((d) => d.categorie))];
  $("#filtre-categorie").innerHTML += categories.map((c) => `<option>${echapper(c)}</option>`).join("");

  $("#situations").innerHTML = SITUATIONS
    .map(([titre, question]) => `<button type="button" data-question="${echapper(question)}" title="${echapper(question)}">${echapper(titre)}</button>`).join("");
  dessinerHistorique();

  $("#activer-ia").checked = preferences.ia;
  $("#recherche-ia").checked = preferences.rechercheIA;
  remplirTableTextes();
  // Interrogé à part : un serveur d'IA lent ne retarde pas l'affichage.
  apiIA.etat(false).then((ia) => {
    appliquerEtatIA(ia);
    if (preferences.ia && !(ia.modeles || []).length && iaConfiguree(ia)) apiIA.etat(true).then(appliquerEtatIA);
  });
}

/* =========================================================================
   Onglet 1 : questions
   ========================================================================= */

$("#form-question").addEventListener("submit", (ev) => { ev.preventDefault(); poserQuestion(); });
for (const zone of ["#situations", "#historique"]) {
  $(zone).addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    $("#champ-question").value = b.dataset.question;
    poserQuestion();
  });
}
// « / » : revenir à la question depuis n'importe où (hors champ de saisie).
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "/" || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target.closest("input, textarea, select, [contenteditable]")) return;
  ev.preventDefault();
  afficherOnglet("questions");
  $("#champ-question").focus();
  $("#champ-question").select();
});

function dessinerHistorique() {
  const historique = stockage.lire("historique", []);
  $("#bloc-historique").hidden = !historique.length;
  $("#historique").innerHTML = historique
    .map((q) => `<button type="button" data-question="${echapper(q)}" title="${echapper(q)}">${echapper(q.length > 70 ? q.slice(0, 68) + "…" : q)}</button>`).join("");
}
function memoriserQuestion(question) {
  const historique = [question, ...stockage.lire("historique", []).filter((q) => q !== question)].slice(0, 12);
  stockage.ecrire("historique", historique);
  dessinerHistorique();
}
$("#effacer-historique").addEventListener("click", () => { stockage.ecrire("historique", []); dessinerHistorique(); });

function docsDeCategorie() {
  const cat = $("#filtre-categorie").value;
  return cat ? etat.infos.documents.filter((d) => d.categorie === cat).map((d) => d.id) : [];
}

/** Surligne dans un texte les mots proches des termes de la question. */
function surlignerTermes(texte, termes) {
  const racines = termes.map((t) => plier(t)).map((t) => t.slice(0, Math.max(4, t.length - 2)));
  const plie = plier(texte);
  const intervalles = [];
  const mot = /[\p{L}\p{N}]+/gu;
  let m;
  while ((m = mot.exec(plie))) {
    if (racines.some((r) => m[0].startsWith(r) && m[0].length >= r.length)) intervalles.push([m.index, m.index + m[0].length]);
  }
  return surligner(texte, intervalles);
}

function lienSource(docId, page, libelle, cible = "") {
  return `<a class="lien" data-doc="${echapper(docId)}" data-page="${page}" data-cible="${echapper(cible)}">${echapper(libelle)}</a>`;
}
const libellePassage = (p) => `${p.doc_titre}${p.titres?.length ? " — " + p.titres.at(-1) : ""}, p. ${p.page}`;

const iaActive = () => $("#activer-ia").checked && !$("#modele-ia").disabled;

async function poserQuestion() {
  const question = $("#champ-question").value.trim();
  const zone = $("#resultats-question");
  if (!question) return;
  memoriserQuestion(question);
  etat.derniere = { question, reponse: "" };
  zone.innerHTML = `<p class="attente">Recherche dans le règlement…</p>`;
  const docs = docsDeCategorie();
  const r = await api.question(question, docs, 8);
  const avecIA = iaActive();
  if ((!r.passages || !r.passages.length) && !avecIA) {
    zone.innerHTML = `<div class="carte"><p class="vide">Aucun passage pertinent trouvé. Essayez avec d'autres mots (ex. « volant », « forfait », « tenue »)
      ou activez la recherche assistée par l'IA.</p></div>`;
    return;
  }

  let html = blocConfiance(r);
  if (avecIA) {
    html += `<div class="carte reponse-ia" id="reponse-ia"><h2>Réponse de l'IA</h2>
      <p class="attente">${$("#recherche-ia").checked ? "Recherche assistée puis rédaction" : "Rédaction"} avec ${echapper(etat.ia.nom)} · ${echapper($("#modele-ia").value)}…</p></div>`;
  }
  if (r.reponse_courte.length) {
    html += `<div class="carte reponse-courte"><h2>L'essentiel (phrases les plus pertinentes)</h2><ul>` +
      r.reponse_courte.map((p) => `<li>${surlignerTermes(p.texte, r.termes)}<br><span class="source">${lienSource(p.doc_id, p.page, `${p.doc_titre}${p.article ? " — " + p.article : ""}, p. ${p.page}`, p.texte)}</span></li>`).join("") +
      `</ul></div>`;
  }
  if (r.passages.length) {
    html += `<h2 class="titre-passages">Passages du règlement</h2>`;
    html += r.passages.map((p, i) => `
      <div class="carte passage">
        <div class="tete">
          <span class="doc">[${i + 1}] ${echapper(p.doc_titre)}</span>
          <span class="jauge" title="Pertinence : ${p.pertinence} %"><span style="width:${p.pertinence}%"></span></span>
        </div>
        <div class="fil">${echapper(p.titres.join(" › ") || p.categorie)} · page ${p.page}</div>
        <div class="extrait replie">${surlignerTermes(p.texte, r.termes)}</div>
        <div class="actions">
          <a class="lien deplier">Afficher tout</a>
          ${lienSource(p.doc_id, p.page, "Voir dans le règlement", p.texte)}
          ${pdfLien(p.doc_id, p.page)}
        </div>
      </div>`).join("");
  }
  html += `<p class="avertissement">Aide à la décision : vérifiez toujours le passage complet. Seul le texte officiel fait foi,
    ainsi que le règlement particulier de la compétition.</p>`;
  zone.innerHTML = html;
  $("#questions").scrollTop = 0; // question et réponse visibles ensemble

  if (avecIA) redigerAvecIA(question, docs);
}

/** Indice de confiance de la recherche, mots ajoutés (synonymes) et fautes corrigées. */
function blocConfiance(r) {
  const c = r.confiance;
  if (!c) return "";
  const classe = { "élevée": "elevee", moyenne: "moyenne", faible: "faible" }[c.niveau];
  const explication = "Calculé à partir de la part des notions de la question retrouvées dans le meilleur passage " +
    "(les mots rares comptent davantage) et de la force de la correspondance. Plafonné à 95 % : vérifiez toujours le texte.";
  let html = `<div class="bandeau-confiance"><span class="confiance ${classe}" title="${echapper(explication)}">
    Confiance de la recherche : <strong>${c.pourcentage} %</strong> · ${echapper(c.niveau)}</span>
    <span class="detail-confiance">${c.trouves}/${c.total} notion${c.total > 1 ? "s" : ""} de la question retrouvée${c.trouves > 1 ? "s" : ""}</span>`;
  if (r.corrections?.length) {
    html += `<span class="detail-confiance">Corrigé : ${r.corrections.map(([m, p]) => `${echapper(m)} → <em>${p.map(echapper).join(", ")}</em>`).join(" ; ")}</span>`;
  }
  if (r.elargissement?.length) {
    html += `<span class="detail-confiance">Recherche élargie : <em>${r.elargissement.slice(0, 8).map(echapper).join(", ")}</em></span>`;
  }
  return html + `</div>`;
}

function pdfLien(docId, page) {
  const d = etat.infos.documents.find((x) => x.id === docId);
  if (!d) return "";
  const fichier = d.pdf_local ? `pdf/${encodeURIComponent(d.fichier)}#page=${page}` : d.url;
  return `<a class="lien" href="${echapper(fichier)}" target="_blank" rel="noopener">PDF original</a>`;
}

/** Mise en forme sûre de la réponse : le texte est échappé AVANT d'ajouter gras, listes et renvois [n]. */
function rendreReponse(texte, passages) {
  const enLigne = (s) => s
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[(\d{1,2}(?:\s*[,;]\s*\d{1,2})*)\]/g, (tout, numeros) => numeros.split(/[,;]/).map((n) => {
      n = Number(n.trim());
      return passages[n - 1] ? `<a class="lien renvoi" data-renvoi="${n}" title="${echapper(libellePassage(passages[n - 1]))}">[${n}]</a>` : `[${n}]`;
    }).join(""));
  let html = "", liste = false;
  for (const ligne of echapper(texte).split("\n")) {
    const puce = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/.exec(ligne);
    if (puce) {
      if (!liste) { html += "<ul>"; liste = true; }
      html += `<li>${enLigne(puce[1])}</li>`;
      continue;
    }
    if (liste) { html += "</ul>"; liste = false; }
    const titre = /^\s*#{1,6}\s+(.*)$/.exec(ligne);
    if (titre) html += `<p><strong>${enLigne(titre[1])}</strong></p>`;
    else if (ligne.trim()) html += `<p>${enLigne(ligne)}</p>`;
  }
  return html + (liste ? "</ul>" : "");
}

async function redigerAvecIA(question, docs) {
  const boite = $("#reponse-ia");
  const debut = performance.now();
  try {
    const r = await apiIA.repondre(question, docs, $("#recherche-ia").checked, $("#modele-ia").value);
    if (!boite.isConnected) return; // une autre question a été posée entre-temps
    etat.passagesIA = r.passages;
    const secondes = ((performance.now() - debut) / 1000).toFixed(1);
    // « **Confiance :** 80 % » : extrait de la réponse et affiché à part.
    let texteIA = r.reponse, confianceIA = "";
    const ligne = /^[ \t>*_-]*\**\s*Confiance\s*\**\s*:\s*\**\s*(\d{1,3})\s*%[^\n]*$/im.exec(texteIA);
    if (ligne) {
      const n = Math.min(100, Number(ligne[1]));
      const classe = n >= 70 ? "elevee" : n >= 40 ? "moyenne" : "faible";
      confianceIA = `<span class="confiance ${classe}" title="Estimation donnée par l'IA elle-même : indicative, non calibrée.">Confiance de l'IA : <strong>${n} %</strong></span>`;
      texteIA = texteIA.replace(ligne[0], "").trim();
    }
    etat.derniere.reponse = texteIA;
    boite.innerHTML = `<h2>Réponse de l'IA ${confianceIA} <span class="meta-ia">${echapper(r.fournisseur || "")} · ${echapper(r.modele || "")} · ${secondes} s</span></h2>
      ${r.avertissement ? `<p class="note-ia">${echapper(r.avertissement)}</p>` : ""}
      <div class="texte-ia">${rendreReponse(texteIA, r.passages)}</div>
      ${r.mots_cles ? `<p class="note-ia">Recherche assistée : <em>${echapper(r.mots_cles)}</em></p>` : ""}
      <details class="sources-ia"${r.passages.length ? "" : " hidden"}><summary>Sources fournies à l'IA (${r.passages.length})</summary><ol>` +
      r.passages.map((p) => `<li>${lienSource(p.doc_id, p.page, libellePassage(p), p.texte)}</li>`).join("") +
      `</ol></details>
      <p class="note-ia">Réponse générée par une IA à partir des extraits ci-dessus : contrôlez les références avant de décider.</p>`;
  } catch (e) {
    if (!boite.isConnected) return;
    boite.innerHTML = `<h2>Réponse de l'IA</h2><p class="vide">L'IA n'a pas pu répondre : ${lier(e.message || String(e))}</p>
      <p class="note-ia">Les passages ci-dessous restent valables. Vérifiez les « Réglages IA ».</p>`;
  }
}

/* ---------- réglages de l'IA ---------- */

const iaConfiguree = (ia) => {
  const f = (ia.fournisseurs || []).find((x) => x.id === ia.actif);
  return !f || !f.cle_requise || f.cle_definie;
};

function appliquerEtatIA(ia) {
  etat.ia = ia;
  const modeles = ia.modeles || [];
  const choix = modeles.includes(ia.modele) ? ia.modele : (ia.modele_suggere || modeles[0]);
  $("#modele-ia").innerHTML = modeles.map((m) => `<option${m === choix ? " selected" : ""}>${echapper(m)}</option>`).join("");
  $("#modele-ia").disabled = !modeles.length;
  $("#etat-ia").classList.toggle("ok", modeles.length > 0);
  if (modeles.length) $("#etat-ia").textContent = `IA prête : ${ia.nom}`;
  else if (!iaConfiguree(ia)) $("#etat-ia").textContent = `IA : clé ${ia.nom} à saisir dans les réglages`;
  else if (ia.erreur) $("#etat-ia").textContent = `IA indisponible (${ia.nom}) — recherche classique seule`;
  else $("#etat-ia").textContent = `IA : ${ia.nom} (non testée)`;
  $("#etat-ia").title = ia.erreur || ia.url || "";
  remplirReglagesIA(ia.actif);
}

/** Remplit le formulaire de réglages pour le fournisseur choisi dans la liste. */
function remplirReglagesIA(id) {
  const ia = etat.ia;
  const liste = ia.fournisseurs || [];
  $("#ia-fournisseur").innerHTML = liste.map((f) => `<option value="${echapper(f.id)}"${f.id === id ? " selected" : ""}>${echapper(f.nom)}</option>`).join("");
  const f = liste.find((x) => x.id === id) || {};
  $("#ia-aide").textContent = f.aide || "";
  $("#bloc-ia-url").hidden = !f.url_modifiable;
  $("#ia-url").value = f.url_modifiable ? (f.url || "") : "";
  $("#ia-cle").value = "";
  $("#ia-cle").placeholder = f.cle_definie ? "•••••• (enregistrée, laisser vide pour la garder)"
    : f.cle_relais ? "facultative : le relais fournit une clé" : (f.cle_requise ? "collez votre clé ici" : "aucune (facultative)");
  const relais = ia.relais || {};
  $("#bloc-ia-relais").hidden = !relais.disponible || !(relais.relayables || []).includes(id);
  $("#ia-relais").checked = relais.viaRelais !== false;
  $("#lien-cle-ia").hidden = !f.lien_cle;
  $("#lien-cle-ia").href = f.lien_cle || "#";
  $("#ia-effacer-cle").checked = false;
  $("#ia-effacer-cle").parentElement.hidden = !f.cle_definie;
  $("#ia-confidentialite").textContent = (f.confidentialite ? `Confidentialité : ${f.confidentialite}` : "") +
    (f.par_relais ? " Les échanges passent par le relais en ligne du projet, qui ne les enregistre pas." : "");
  $("#ia-stockage").textContent = STATIQUE
    ? "Vos réglages et clés restent dans ce navigateur (stockage local) : ils ne sont envoyés qu'au fournisseur choisi. Sur un ordinateur partagé, effacez la clé après usage."
    : `Réglages enregistrés sur cet ordinateur${ia.stockage ? ` (${ia.stockage})` : ""} ; la clé n'est jamais renvoyée à la page.`;
}

$("#ia-fournisseur").addEventListener("change", () => remplirReglagesIA($("#ia-fournisseur").value));
$("#bouton-reglages-ia").addEventListener("click", () => {
  $("#reglages-ia").hidden = !$("#reglages-ia").hidden;
  if (!$("#reglages-ia").hidden) $("#ia-fournisseur").focus();
});
$("#fermer-reglages-ia").addEventListener("click", () => ($("#reglages-ia").hidden = true));
$("#modele-ia").addEventListener("change", () =>
  // Le modèle choisi devient le modèle par défaut de ce fournisseur.
  apiIA.modifier({ modele: $("#modele-ia").value, tester: false }).catch(() => {}));

for (const [id, cle] of [["#activer-ia", "ia"], ["#recherche-ia", "rechercheIA"]]) {
  $(id).addEventListener("change", () => {
    preferences[cle] = $(id).checked;
    stockage.ecrire("preferences", preferences);
    if ($(id).checked && etat.ia && !(etat.ia.modeles || []).length) {
      if (iaConfiguree(etat.ia)) {
        $("#etat-ia").textContent = "IA : connexion…";
        apiIA.etat(true).then(appliquerEtatIA);
      } else {
        $("#reglages-ia").hidden = false;
        $("#ia-cle").focus();
      }
    }
  });
}

$("#reglages-ia").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const resultat = $("#resultat-test-ia");
  resultat.className = "resultat-test";
  resultat.textContent = "Connexion…";
  const corps = { fournisseur: $("#ia-fournisseur").value, tester: true };
  if (!$("#bloc-ia-relais").hidden) corps.viaRelais = $("#ia-relais").checked;
  if (!$("#bloc-ia-url").hidden) corps.url = $("#ia-url").value.trim();
  if ($("#ia-cle").value.trim()) corps.cle = $("#ia-cle").value.trim();
  else if ($("#ia-effacer-cle").checked) corps.cle = "";
  try {
    const r = await apiIA.modifier(corps);
    appliquerEtatIA(r);
    if (r.erreur) {
      resultat.classList.add("echec");
      resultat.innerHTML = `Échec : ${lier(r.erreur)}`;
    } else if (!r.modeles.length) {
      resultat.classList.add("echec");
      resultat.textContent = r.actif === "local"
        ? "Serveur joint, mais aucun modèle installé (ex. : docker exec ollama ollama pull mistral)."
        : "Connecté, mais aucun modèle de texte disponible avec cette clé.";
    } else {
      resultat.classList.add("succes");
      resultat.textContent = `Connecté à ${r.nom} : ${r.modeles.length} modèle(s), « ${$("#modele-ia").value} » sélectionné.` +
        ($("#activer-ia").checked ? "" : " Cochez « Réponse par l'IA » pour l'utiliser.");
    }
  } catch (e) {
    resultat.classList.add("echec");
    resultat.textContent = `Erreur : ${e.message || e}`;
  }
});

$("#resultats-question").addEventListener("click", (ev) => {
  const lien = ev.target.closest("a");
  if (!lien) return;
  if (lien.classList.contains("deplier")) {
    const extrait = lien.closest(".passage").querySelector(".extrait");
    extrait.classList.toggle("replie");
    lien.textContent = extrait.classList.contains("replie") ? "Afficher tout" : "Replier";
  } else if (lien.dataset.renvoi) {
    const p = etat.passagesIA[Number(lien.dataset.renvoi) - 1];
    ouvrirDepuisQuestion(p.doc_id, p.page, p.texte);
  } else if (lien.dataset.doc) {
    ouvrirDepuisQuestion(lien.dataset.doc, Number(lien.dataset.page), lien.dataset.cible);
  }
});

/* =========================================================================
   Suggérer une amélioration (ticket GitHub)
   ========================================================================= */

const dialogue = $("#dialogue-suggestion");
let ouvertureSuggestion = 0;

$("#bouton-suggestion").addEventListener("click", () => {
  ouvertureSuggestion = Date.now();
  $("#resultat-suggestion").textContent = "";
  $("#resultat-suggestion").className = "resultat-test";
  $("#envoyer-suggestion").disabled = false;
  $("#sugg-contexte").checked = false;
  $("#sugg-contexte").parentElement.hidden = !etat.derniere;
  $("#aide-suggestion").textContent = CONFIG_APP.relais
    ? "Votre suggestion sera publiée anonymement dans les tickets (issues) du projet sur GitHub : aucun compte n'est nécessaire et aucune information sur vous n'est transmise."
    : "Votre suggestion ouvrira un ticket (issue) prérempli sur GitHub : il faut un compte GitHub pour le publier.";
  dialogue.showModal();
  $("#sugg-titre").focus();
});
$("#annuler-suggestion").addEventListener("click", () => dialogue.close());

function contenuSuggestion() {
  let description = $("#sugg-description").value.trim();
  if ($("#sugg-contexte").checked && etat.derniere) {
    description += `\n\n---\n**Question posée :** ${etat.derniere.question}`;
    if (etat.derniere.reponse) description += `\n\n**Réponse de l'IA :**\n${etat.derniere.reponse.split("\n").map((l) => "> " + l).join("\n")}`;
  }
  return {
    type: $("#sugg-type").value,
    titre: $("#sugg-titre").value.trim(),
    description,
    version: `${STATIQUE ? "en ligne" : "application"} ${etat.infos?.version || ""}`.trim(),
    saison: etat.infos?.saison || "",
  };
}

$("#form-suggestion").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const resultat = $("#resultat-suggestion");
  const s = contenuSuggestion();
  resultat.className = "resultat-test";
  if ($("#sugg-site").value) { dialogue.close(); return; } // champ piège rempli : robot
  if (!CONFIG_APP.relais) {
    const corps = `**Type :** ${s.type}\n**Version :** ${s.version} (saison ${s.saison})\n\n${s.description}`;
    const url = `https://github.com/${CONFIG_APP.depot}/issues/new?labels=suggestion&title=${encodeURIComponent("[Suggestion] " + s.titre)}&body=${encodeURIComponent(corps)}`;
    window.open(url, "_blank", "noopener");
    resultat.classList.add("succes");
    resultat.textContent = "Ticket prérempli ouvert dans un nouvel onglet : validez-le sur GitHub.";
    return;
  }
  $("#envoyer-suggestion").disabled = true;
  resultat.textContent = "Envoi…";
  try {
    const rep = await fetch(`${CONFIG_APP.relais}/suggestion`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...s, delai: Date.now() - ouvertureSuggestion }),
    });
    const r = await rep.json().catch(() => ({}));
    if (!rep.ok) throw new Error(r.erreur || `HTTP ${rep.status}`);
    resultat.classList.add("succes");
    resultat.innerHTML = `Merci ! Suggestion publiée : <a class="lien" href="${echapper(r.url)}" target="_blank" rel="noopener">ticket n° ${Number(r.numero)}</a>.`;
    $("#sugg-titre").value = $("#sugg-description").value = "";
  } catch (e) {
    $("#envoyer-suggestion").disabled = false;
    resultat.classList.add("echec");
    resultat.textContent = `Envoi impossible : ${e.message || e}. Réessayez plus tard.`;
  }
});

async function ouvrirDepuisQuestion(docId, page, passage) {
  afficherOnglet("reglement");
  await chargerCorpus();
  ouvrirDocument(docId, { page, cible: passage });
}

/* =========================================================================
   Onglet 2 : consultation et recherche
   ========================================================================= */

let promesseCorpus = null;
function chargerCorpus() {
  if (!promesseCorpus) {
    promesseCorpus = api.corpus().then((c) => {
      etat.corpus = c;
      for (const d of c.documents) {
        d.pagesPliees = d.pages.map(plier);
        etat.docs.set(d.id, d);
      }
      dessinerListeDocs();
    });
  }
  return promesseCorpus;
}

function dessinerListeDocs(compteParDoc = null) {
  const filtre = plier($("#filtre-docs").value.trim());
  let html = "", categorie = null;
  for (const d of etat.corpus.documents) {
    if (filtre && !plier(d.titre).includes(filtre)) continue;
    if (compteParDoc && $("#portee-recherche").value === "tous" && !compteParDoc.get(d.id) && $("#champ-recherche").value.trim()) continue;
    if (d.categorie !== categorie) {
      categorie = d.categorie;
      html += `<div class="categorie-docs">${echapper(categorie)}</div>`;
    }
    const n = compteParDoc?.get(d.id);
    html += `<button class="element-doc${etat.docCourant === d.id ? " actif" : ""}" data-doc="${echapper(d.id)}">
      <span>${echapper(d.titre)}</span>${n ? `<span class="nb">${n}</span>` : ""}</button>`;
  }
  $("#arbre-docs").innerHTML = html || `<p class="vide">Aucun texte.</p>`;
}
$("#filtre-docs").addEventListener("input", () => dessinerListeDocs(compterParDoc()));
$("#arbre-docs").addEventListener("click", (ev) => {
  const b = ev.target.closest(".element-doc");
  if (!b) return;
  const premiere = etat.occurrences.findIndex((o) => o.doc === b.dataset.doc);
  if (premiere >= 0) allerA(premiere);
  else ouvrirDocument(b.dataset.doc);
});

const RE_TITRE = /^(?:(?:Article|Art\.)\s*\d+[\w.]*|\d{1,2}\.(?:\d{1,2}\.?){0,4}|[IVX]+\.?)\s+[«\[(A-ZÀ-Ý]/;

/** Affiche un document, avec le surlignage des occurrences de recherche. */
function ouvrirDocument(docId, { page = null, cible = null, occurrence = null } = {}) {
  const d = etat.docs.get(docId);
  if (!d) return;
  etat.docCourant = docId;
  document.querySelectorAll(".element-doc").forEach((b) => b.classList.toggle("actif", b.dataset.doc === docId));
  const infos = etat.infos.documents.find((x) => x.id === docId);

  // Occurrences de ce document, regroupées par page.
  const parPage = new Map();
  etat.occurrences.forEach((o, i) => {
    if (o.doc !== docId) return;
    if (!parPage.has(o.page)) parPage.set(o.page, []);
    parPage.get(o.page).push([o.debut, o.fin, i]);
  });

  // Passage ciblé (depuis l'onglet questions) : première ligne retrouvée dans la page.
  let cibleDebut = -1, cibleFin = -1;
  if (cible && page) {
    const premiereLigne = cible.split("\n").find((l) => l.trim().length > 15) || cible.split("\n")[0];
    cibleDebut = d.pages[page - 1]?.indexOf(premiereLigne.trim()) ?? -1;
    if (cibleDebut >= 0) cibleFin = cibleDebut + cible.length;
  }

  let html = `<h2>${echapper(d.titre)}</h2><div class="meta">${echapper(d.categorie)} · ${d.pages.length} page(s) · ${pdfLien(docId, 1)}</div>`;
  d.pages.forEach((texte, p) => {
    const numero = p + 1;
    const marques = parPage.get(numero) || [];
    html += `<section class="page-doc" data-page="${numero}"><div class="num-page">page ${numero}</div>`;
    let decalage = 0;
    for (const ligne of texte.split("\n")) {
      const debut = decalage, fin = decalage + ligne.length;
      decalage = fin + 1;
      const locales = marques
        .filter(([a, b]) => a < fin && b > debut)
        .map(([a, b, i]) => [Math.max(a, debut) - debut, Math.min(b, fin) - debut, i]);
      const classes = ["ligne"];
      if (RE_TITRE.test(ligne) && ligne.length < 110 && !/[;,]$/.test(ligne)) classes.push("titre-art");
      if (numero === page && cibleDebut >= 0 && debut < cibleFin && fin > cibleDebut) classes.push("cible");
      html += `<p class="${classes.join(" ")}">${surligner(ligne, locales, (i) => ` data-occ="${i}"`) || "&nbsp;"}</p>`;
    }
    html += `</section>`;
  });
  const zone = $("#texte-doc");
  zone.innerHTML = html;

  if (occurrence !== null) {
    activerMarque(occurrence);
  } else if (page) {
    const el = zone.querySelector(".cible") || zone.querySelector(`.page-doc[data-page="${page}"]`);
    if (el) el.scrollIntoView({ block: "center" });
  } else {
    zone.scrollTop = 0;
  }
}

function activerMarque(i) {
  document.querySelectorAll("mark.actif").forEach((m) => m.classList.remove("actif"));
  const marques = document.querySelectorAll(`mark[data-occ="${i}"]`);
  marques.forEach((m) => m.classList.add("actif"));
  if (marques[0]) marques[0].scrollIntoView({ block: "center" });
  document.querySelectorAll(".occurrence").forEach((o) => (o.style.background = Number(o.dataset.occ) === i ? "var(--accent-clair)" : ""));
}

/** Recherche plein texte (sans tenir compte des accents ni des majuscules). */
function rechercher() {
  const requete = plier($("#champ-recherche").value).replace(/\s+/g, " ").trim();
  const motEntier = $("#mot-entier").checked;
  const portee = $("#portee-recherche").value;
  etat.occurrences = [];
  etat.occurrenceActive = -1;
  if (requete.length >= 2) {
    for (const d of etat.corpus.documents) {
      if (portee === "doc" && d.id !== etat.docCourant) continue;
      d.pagesPliees.forEach((pli, p) => {
        const compacte = pli; // espaces déjà normalisés par plier() pour \n
        let i = compacte.indexOf(requete);
        while (i >= 0) {
          const fin = i + requete.length;
          if (!motEntier || (!estLettre(compacte[i - 1]) && !estLettre(compacte[fin]))) {
            etat.occurrences.push({ doc: d.id, page: p + 1, debut: i, fin });
          }
          i = compacte.indexOf(requete, i + 1);
        }
      });
    }
  }
  afficherResultatsRecherche();
}

function compterParDoc() {
  const compte = new Map();
  for (const o of etat.occurrences) compte.set(o.doc, (compte.get(o.doc) || 0) + 1);
  return compte;
}

function afficherResultatsRecherche() {
  const occ = etat.occurrences;
  const requete = $("#champ-recherche").value.trim();
  const compte = compterParDoc();
  dessinerListeDocs(compte);
  $("#compteur").textContent = requete ? `0 / ${occ.length}` : "–";
  const panneau = $("#resultats-recherche");
  panneau.hidden = !requete;
  if (!requete) { if (etat.docCourant) ouvrirDocument(etat.docCourant); return; }
  if (!occ.length) {
    panneau.innerHTML = `<p class="titre">Aucun résultat pour « ${echapper(requete)} ».</p>`;
    if (etat.docCourant) ouvrirDocument(etat.docCourant);
    return;
  }
  const LIMITE = 400;
  let html = `<p class="titre">${occ.length} occurrence(s) dans ${compte.size} texte(s)${occ.length > LIMITE ? ` — ${LIMITE} premières affichées` : ""}</p>`;
  occ.slice(0, LIMITE).forEach((o, i) => {
    const d = etat.docs.get(o.doc);
    const texte = d.pages[o.page - 1];
    const a = Math.max(0, o.debut - 70), b = Math.min(texte.length, o.fin + 90);
    const extrait = (a > 0 ? "…" : "") + echapper(texte.slice(a, o.debut).replace(/\n/g, " ")) + "<mark>" +
      echapper(texte.slice(o.debut, o.fin)) + "</mark>" + echapper(texte.slice(o.fin, b).replace(/\n/g, " ")) + (b < texte.length ? "…" : "");
    html += `<button class="occurrence" data-occ="${i}"><span class="ou">${echapper(d.titre)} · p. ${o.page}</span>${extrait}</button>`;
  });
  panneau.innerHTML = html;
  allerA(0);
}

function allerA(i) {
  const occ = etat.occurrences;
  if (!occ.length) return;
  i = (i + occ.length) % occ.length;
  etat.occurrenceActive = i;
  $("#compteur").textContent = `${i + 1} / ${occ.length}`;
  if (etat.docCourant !== occ[i].doc || !document.querySelector(`mark[data-occ="${i}"]`)) {
    ouvrirDocument(occ[i].doc, { occurrence: i });
  } else {
    activerMarque(i);
  }
  const bouton = document.querySelector(`.occurrence[data-occ="${i}"]`);
  if (bouton) bouton.scrollIntoView({ block: "nearest" });
}

$("#form-recherche").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  await chargerCorpus();
  rechercher();
});
$("#champ-recherche").addEventListener("keydown", (ev) => {
  // Entrée sur une recherche déjà faite = occurrence suivante.
  if (ev.key === "Enter" && etat.occurrences.length && ev.target.dataset.derniere === ev.target.value) {
    ev.preventDefault();
    allerA(etat.occurrenceActive + (ev.shiftKey ? -1 : 1));
  } else if (ev.key === "Enter") {
    ev.target.dataset.derniere = ev.target.value;
  }
});
$("#champ-recherche").addEventListener("search", () => { if (!$("#champ-recherche").value) { etat.occurrences = []; afficherResultatsRecherche(); } });
$("#mot-entier").addEventListener("change", () => $("#champ-recherche").value && rechercher());
$("#portee-recherche").addEventListener("change", () => $("#champ-recherche").value && rechercher());
$("#suivant").addEventListener("click", () => allerA(etat.occurrenceActive + 1));
$("#precedent").addEventListener("click", () => allerA(etat.occurrenceActive - 1));
$("#resultats-recherche").addEventListener("click", (ev) => {
  const b = ev.target.closest(".occurrence");
  if (b) allerA(Number(b.dataset.occ));
});

/* =========================================================================
   Onglet 3 : textes inclus
   ========================================================================= */

function remplirTableTextes() {
  const { saison, source, documents } = etat.infos;
  $("#intro-textes").innerHTML = `L'application contient <strong>${documents.length} textes officiels</strong> de la Fédération Française de Badminton,
    issus du <a class="lien" href="${echapper(source)}" target="_blank" rel="noopener">Guide du Badminton</a> (saison ${echapper(saison)}).
    Ils sont stockés sur votre ordinateur : sans IA en ligne, aucune question n'est envoyée sur Internet.`;
  if (STATIQUE) {
    const date = new Date(etat.infos.date_textes).toLocaleDateString("fr-FR");
    $("#intro-textes").innerHTML = `Cette version en ligne contient <strong>${documents.length} textes officiels</strong> de la Fédération Française de Badminton,
      issus du <a class="lien" href="${echapper(source)}" target="_blank" rel="noopener">Guide du Badminton</a> (saison ${echapper(saison)}),
      dans leur version du <strong>${echapper(date)}</strong>. La recherche se fait dans votre navigateur ; seule l'IA, si vous l'activez, envoie la question et les extraits au fournisseur choisi.`;
    $("#note-textes").innerHTML = `Copie figée des textes : elle ne se met pas à jour automatiquement. Les PDF sont aussi dans le dossier
      <a class="lien" href="https://github.com/nathan33670-spec/Reglement-Badminton/tree/main/reglements" target="_blank" rel="noopener">reglements/</a> du dépôt.
      Pour des textes à jour, utilisez l'<a class="lien" href="${URL_RELEASES}" target="_blank" rel="noopener">application portable</a>.
      Seul le texte officiel publié par la FFBaD fait foi.`;
  }
  let html = `<table><thead><tr><th>Référence</th><th>Texte</th><th>Pages</th><th>Source</th></tr></thead><tbody>`;
  let categorie = null;
  for (const d of documents) {
    if (d.categorie !== categorie) {
      categorie = d.categorie;
      html += `<tr class="groupe"><td colspan="4">${echapper(categorie)}</td></tr>`;
    }
    html += `<tr><td>${echapper(d.id)}</td><td><a class="lien" data-doc="${echapper(d.id)}">${echapper(d.titre)}</a></td>
      <td>${d.pages}</td><td><a class="lien" href="${echapper(d.url)}" target="_blank" rel="noopener">officielle</a></td></tr>`;
  }
  $("#table-textes").innerHTML = html + `</tbody></table>`;
}
$("#table-textes").addEventListener("click", async (ev) => {
  const lien = ev.target.closest("a[data-doc]");
  if (!lien) return;
  afficherOnglet("reglement");
  await chargerCorpus();
  ouvrirDocument(lien.dataset.doc);
});

demarrer();

// Version en ligne : installable et utilisable hors ligne (voir pwa/sw.js).
if (STATIQUE && "serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
