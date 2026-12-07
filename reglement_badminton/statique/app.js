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
const URL_RELEASES = "https://github.com/nathan33670-spec/Reglement-Badminton/releases/latest";
let moteurStatique = null;

const api = {
  async infos() {
    if (!STATIQUE) return (await fetch("api/infos")).json();
    const index = await (await fetch("donnees/index.json")).json();
    moteurStatique = window.creerMoteur(index);
    return { saison: index.saison, source: index.source, documents: index.documents, date_textes: index.date_textes };
  },
  async question(question, docs, nombre) {
    if (STATIQUE) return moteurStatique.interroger(question, nombre, docs);
    const url = `api/question?q=${encodeURIComponent(question)}&n=${nombre}` + (docs.length ? `&docs=${encodeURIComponent(docs.join(","))}` : "");
    return (await fetch(url)).json();
  },
  corpus: () => fetch(STATIQUE ? "donnees/corpus.json" : "api/corpus").then((r) => r.json()),
};

/* =========================================================================
   Démarrage
   ========================================================================= */

async function demarrer() {
  etat.infos = await api.infos();
  const { saison, documents } = etat.infos;
  $("#sous-titre").textContent = STATIQUE
    ? `Guide du Badminton FFBaD — saison ${saison} · ${documents.length} textes · version en ligne (textes du ${new Date(etat.infos.date_textes).toLocaleDateString("fr-FR")})`
    : `Guide du Badminton FFBaD — saison ${saison} · ${documents.length} textes · 100 % local`;
  if (STATIQUE) {
    // Pas de serveur : ni IA, ni mise à jour des textes.
    $("#zone-ia").hidden = true;
    $("#bandeau-statique").hidden = false;
    $("#bandeau-statique").innerHTML = `Version en ligne : les textes sont ceux du <strong>${echapper(new Date(etat.infos.date_textes).toLocaleDateString("fr-FR"))}</strong>
      et ne se mettent pas à jour. Les recherches se font dans votre navigateur.
      Pour l'IA et les textes à jour : <a class="lien" href="${URL_RELEASES}" target="_blank" rel="noopener">application portable</a>.`;
  }

  const categories = [...new Set(documents.map((d) => d.categorie))];
  $("#filtre-categorie").innerHTML += categories.map((c) => `<option>${echapper(c)}</option>`).join("");

  const exemples = [
    "Combien de temps dure l'intervalle à 11 points ?",
    "Un conseiller peut-il coacher pendant un échange ?",
    "Que risque un joueur forfait sans justificatif ?",
    "À quelle hauteur doit être le filet ?",
    "Que signifie un carton noir ?",
    "Un minime peut-il jouer en senior en tournoi ?",
    "Quand le volant touche le filet au service, y a-t-il let ?",
    "Quelles sont les règles sur les tenues et la publicité ?",
  ];
  $("#exemples").innerHTML = exemples.map((e) => `<button type="button">${echapper(e)}</button>`).join("");
  $("#exemples").addEventListener("click", (ev) => {
    if (ev.target.tagName !== "BUTTON") return;
    $("#champ-question").value = ev.target.textContent;
    poserQuestion();
  });

  remplirTableTextes();
  // Interrogé à part : un serveur d'IA distant lent ne retarde pas l'affichage.
  if (!STATIQUE) fetch("api/ia/config").then((r) => r.json()).then(appliquerEtatIA);
}

/* =========================================================================
   Onglet 1 : questions
   ========================================================================= */

$("#form-question").addEventListener("submit", (ev) => { ev.preventDefault(); poserQuestion(); });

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

async function poserQuestion() {
  const question = $("#champ-question").value.trim();
  const zone = $("#resultats-question");
  if (!question) return;
  zone.innerHTML = `<p class="attente">Recherche dans le règlement…</p>`;
  const docs = docsDeCategorie();
  const r = await api.question(question, docs, 8);
  if (!r.passages || !r.passages.length) {
    zone.innerHTML = `<div class="carte"><p class="vide">Aucun passage pertinent trouvé. Essayez avec d'autres mots (ex. « volant », « forfait », « tenue »).</p></div>`;
    return;
  }

  let html = "";
  if (!$("#activer-ia").disabled && $("#activer-ia").checked) {
    html += `<div class="carte reponse-ia" id="reponse-ia"><h2>Réponse rédigée (IA)</h2><span class="attente">Rédaction en cours avec ${echapper($("#modele-ia").value)}…</span></div>`;
  }
  if (r.reponse_courte.length) {
    html += `<div class="carte reponse-courte"><h2>L'essentiel (phrases les plus pertinentes)</h2><ul>` +
      r.reponse_courte.map((p) => `<li>${surlignerTermes(p.texte, r.termes)}<br><span class="source">${lienSource(p.doc_id, p.page, `${p.doc_titre}${p.article ? " — " + p.article : ""}, p. ${p.page}`, p.texte)}</span></li>`).join("") +
      `</ul></div>`;
  }
  html += `<h2 style="font-size:1rem;margin:18px 0 8px">Passages du règlement</h2>`;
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
  html += `<p class="avertissement">Les réponses sont extraites automatiquement des textes officiels : vérifiez toujours le passage complet. Seul le texte officiel fait foi.</p>`;
  zone.innerHTML = html;

  if (document.getElementById("reponse-ia")) redigerAvecIA(question, docs);
}

function pdfLien(docId, page) {
  const d = etat.infos.documents.find((x) => x.id === docId);
  if (!d) return "";
  const fichier = d.pdf_local ? `pdf/${encodeURIComponent(d.fichier)}#page=${page}` : d.url;
  return `<a class="lien" href="${echapper(fichier)}" target="_blank" rel="noopener">PDF original</a>`;
}

async function redigerAvecIA(question, docs) {
  const boite = $("#reponse-ia");
  try {
    const rep = await fetch("api/ia", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, docs, modele: $("#modele-ia").value }),
    });
    const r = await rep.json();
    boite.innerHTML = `<h2>Réponse rédigée (IA)</h2>` + (r.erreur ? `<span class="vide">${echapper(r.erreur)}</span>` : echapper(r.reponse));
  } catch (e) {
    boite.innerHTML = `<h2>Réponse rédigée (IA)</h2><span class="vide">Erreur : ${echapper(String(e))}</span>`;
  }
}

/* ---------- réglages du serveur d'IA ---------- */

function appliquerEtatIA(ia) {
  etat.ia = ia;
  const modeles = ia.modeles || [];
  const choix = modeles.includes(ia.modele) ? ia.modele : modeles[0];
  $("#modele-ia").innerHTML = modeles.map((m) => `<option${m === choix ? " selected" : ""}>${echapper(m)}</option>`).join("");
  $("#modele-ia").disabled = $("#activer-ia").disabled = !modeles.length;
  if (!modeles.length) $("#activer-ia").checked = false;
  $("#etat-ia").textContent = modeles.length
    ? `IA connectée : ${ia.url} (${modeles.length} modèle${modeles.length > 1 ? "s" : ""})`
    : `IA non disponible (${ia.url}) — facultatif`;
  $("#etat-ia").classList.toggle("ok", modeles.length > 0);
  $("#ia-url").value = ia.url;
  $("#ia-cle").value = "";
  $("#ia-cle").placeholder = ia.cle_definie ? "•••••• (enregistrée, laisser vide pour la garder)" : "aucune";
  $("#ia-effacer-cle").checked = false;
  $("#ia-effacer-cle").parentElement.hidden = !ia.cle_definie;
}

$("#bouton-reglages-ia").addEventListener("click", () => {
  $("#reglages-ia").hidden = !$("#reglages-ia").hidden;
  if (!$("#reglages-ia").hidden) $("#ia-url").focus();
});
$("#fermer-reglages-ia").addEventListener("click", () => ($("#reglages-ia").hidden = true));
$("#modele-ia").addEventListener("change", () =>
  // Le modèle choisi devient le modèle par défaut.
  fetch("api/ia/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modele: $("#modele-ia").value }) }));

$("#reglages-ia").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const resultat = $("#resultat-test-ia");
  resultat.className = "resultat-test";
  resultat.textContent = "Connexion…";
  const corps = { url: $("#ia-url").value.trim() };
  if ($("#ia-cle").value) corps.cle = $("#ia-cle").value;
  else if ($("#ia-effacer-cle").checked) corps.cle = "";
  try {
    const r = await (await fetch("api/ia/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) })).json();
    if (r.modeles) appliquerEtatIA(r);
    if (r.erreur) {
      resultat.classList.add("echec");
      resultat.textContent = `Échec : ${r.erreur}`;
    } else if (!r.modeles.length) {
      resultat.classList.add("echec");
      resultat.textContent = "Serveur joint, mais aucun modèle installé (ex. : docker exec ollama ollama pull mistral).";
    } else {
      resultat.classList.add("succes");
      resultat.textContent = `Connecté : ${r.modeles.length} modèle(s) disponible(s).`;
    }
  } catch (e) {
    resultat.classList.add("echec");
    resultat.textContent = `Erreur : ${e}`;
  }
});

$("#resultats-question").addEventListener("click", (ev) => {
  const lien = ev.target.closest("a");
  if (!lien) return;
  if (lien.classList.contains("deplier")) {
    const extrait = lien.closest(".passage").querySelector(".extrait");
    extrait.classList.toggle("replie");
    lien.textContent = extrait.classList.contains("replie") ? "Afficher tout" : "Replier";
  } else if (lien.dataset.doc) {
    ouvrirDepuisQuestion(lien.dataset.doc, Number(lien.dataset.page), lien.dataset.cible);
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
    Ils sont stockés sur votre ordinateur : aucune question n'est envoyée sur Internet.`;
  if (STATIQUE) {
    const date = new Date(etat.infos.date_textes).toLocaleDateString("fr-FR");
    $("#intro-textes").innerHTML = `Cette version en ligne contient <strong>${documents.length} textes officiels</strong> de la Fédération Française de Badminton,
      issus du <a class="lien" href="${echapper(source)}" target="_blank" rel="noopener">Guide du Badminton</a> (saison ${echapper(saison)}),
      dans leur version du <strong>${echapper(date)}</strong>. Vos questions sont traitées dans votre navigateur : rien n'est envoyé à un serveur.`;
    $("#note-textes").innerHTML = `Copie figée des textes : elle ne se met pas à jour automatiquement. Les PDF sont aussi dans le dossier
      <a class="lien" href="https://github.com/nathan33670-spec/Reglement-Badminton/tree/main/reglements" target="_blank" rel="noopener">reglements/</a> du dépôt.
      Pour des textes à jour et une réponse rédigée par IA, utilisez l'<a class="lien" href="${URL_RELEASES}" target="_blank" rel="noopener">application portable</a>.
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
