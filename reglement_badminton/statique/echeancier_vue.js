/* Onglet « Échéancier » : formulaire, recalcul automatique et affichage des résultats.
 * Le calcul est dans echeancier.js ; la saisie est conservée dans ce navigateur. */
"use strict";

(function () {
  const E = window.Echeancier;
  const CLE = "reglement-badminton-echeancier";
  const COULEURS = ["#0b5cad", "#2e9d5b", "#c2410c", "#7c3aed", "#b91c1c", "#0e7490", "#a16207", "#be185d", "#4d7c0f", "#475569"];

  const EXEMPLE = {
    niveau: "departemental", type: "ouverte", repos: 20, marge: 10, margeFinales: 10,
    jours: [
      { debut: "08:00", fin: "22:00", terrains: 7, veilleFerie: false },
      { debut: "08:00", fin: "19:00", terrains: 7, veilleFerie: false },
    ],
    series: [
      { nom: "SH R4-R6", discipline: "SH", inscrits: 24, format: "POED", taillePoule: 4, sortants: 2, jourDebut: 0, jourFin: 0 },
      { nom: "SD R4-R6", discipline: "SD", inscrits: 12, format: "POED", taillePoule: 3, sortants: 1, jourDebut: 0, jourFin: 0 },
      { nom: "SH D7-D9", discipline: "SH", inscrits: 32, format: "ED", taillePoule: 4, sortants: 2, jourDebut: 0, jourFin: 0 },
      { nom: "DH R4-R6", discipline: "DH", inscrits: 16, format: "POED", taillePoule: 4, sortants: 2, jourDebut: 1, jourFin: 1 },
      { nom: "DD R4-D9", discipline: "DD", inscrits: 6, format: "PO", taillePoule: 4, sortants: 1, jourDebut: 1, jourFin: 1 },
      { nom: "DX R4-R6", discipline: "DX", inscrits: 16, format: "POED", taillePoule: 4, sortants: 1, jourDebut: 1, jourFin: 1 },
    ],
  };
  const nouvelleSerie = (i) => ({
    nom: `Série ${i + 1}`, discipline: "SH", inscrits: 16, format: "POED", taillePoule: 4, sortants: 2,
    jourDebut: 0, jourFin: 0,
  });
  const nouveauJour = (precedent) => ({ debut: "08:00", fin: "19:00", terrains: precedent ? precedent.terrains : 7, veilleFerie: false });

  let config;
  try { config = JSON.parse(localStorage.getItem(CLE)) || structuredClone(EXEMPLE); } catch (e) { config = structuredClone(EXEMPLE); }
  const enregistrer = () => { try { localStorage.setItem(CLE, JSON.stringify(config)); } catch (e) { /* navigation privée */ } };

  const options = (paires, choisi) => paires.map(([v, t]) => `<option value="${echapper(String(v))}"${String(v) === String(choisi) ? " selected" : ""}>${echapper(t)}</option>`).join("");

  /* ---------- formulaire ---------- */

  function dessinerCompetition() {
    $("#ech-niveau").innerHTML = options(Object.entries(E.DUREES_A07).map(([k, v]) => [k, `${v.nom} (${v.simple} / ${v.double} min)`]), config.niveau);
    $("#ech-type").innerHTML = options(Object.entries(E.TYPES_COMPETITION).map(([k, v]) => [k, `${v.nom} — fin ${E.enHeure(v.fin).replace(":00", " h")}`]), config.type);
    const n = E.DUREES_A07[config.niveau] || E.DUREES_A07.departemental;
    $("#ech-duree-simple").value = config.dureeSimple || n.simple;
    $("#ech-duree-double").value = config.dureeDouble || n.double;
    $("#ech-repos").value = config.repos;
    $("#ech-marge").value = config.marge;
    $("#ech-marge-finales").value = config.margeFinales;
    $("#ech-attente-max").value = config.attenteMax || 120;
    $("#ech-nb-jours").value = config.jours.length;
    $("#ech-jours").innerHTML = config.jours.map((j, d) => `<tr data-jour="${d}">
      <td>Jour ${d + 1}</td>
      <td><input type="time" data-champ="debut" value="${echapper(j.debut)}" aria-label="Jour ${d + 1} : premier match"></td>
      <td><input type="time" data-champ="fin" value="${echapper(j.fin)}" aria-label="Jour ${d + 1} : fin des matchs"></td>
      <td><input type="number" min="1" max="40" data-champ="terrains" value="${Number(j.terrains)}" aria-label="Jour ${d + 1} : terrains"></td>
      <td><input type="checkbox" data-champ="veilleFerie"${j.veilleFerie ? " checked" : ""} aria-label="Jour ${d + 1} : veille de jour férié"></td></tr>`).join("");
  }

  function dessinerSeries() {
    const jours = config.jours.map((_, d) => [d, `Jour ${d + 1}`]);
    $("#ech-series").innerHTML = config.series.map((s, i) => {
      const poules = s.format === "POED";
      return `<div class="ligne-serie" data-serie="${i}" style="--couleur:${COULEURS[i % COULEURS.length]}">
        <label class="large">Nom <input type="text" data-champ="nom" value="${echapper(s.nom || "")}" maxlength="40"></label>
        <label>Discipline <select data-champ="discipline">${options(Object.entries(E.DISCIPLINES).map(([k, v]) => [k, `${k} — ${v.nom}`]), s.discipline)}</select></label>
        <label>Inscrits <span class="aide-inline">(joueurs/paires)</span> <input type="number" min="2" max="256" data-champ="inscrits" value="${Number(s.inscrits) || ""}"></label>
        <label class="large">Format <select data-champ="format">${options(Object.entries(E.FORMATS), s.format)}</select></label>
        <label${poules ? "" : " hidden"}>Taille des poules <select data-champ="taillePoule">${options([3, 4, 5, 6].map((t) => [t, `${t}`]), s.taillePoule)}</select></label>
        <label${poules ? "" : " hidden"}>Sortants par poule <select data-champ="sortants">${options([[1, "1"], [2, "2"]], s.sortants)}</select></label>
        <label>Début <select data-champ="jourDebut">${options(jours, s.jourDebut)}</select></label>
        <label>Fin <select data-champ="jourFin">${options(jours.filter(([d]) => d >= s.jourDebut), Math.max(s.jourFin, s.jourDebut))}</select></label>
        <span class="boutons-serie">
          <button type="button" class="bouton petit" data-action="dupliquer" title="Dupliquer la série">⧉</button>
          <button type="button" class="bouton petit" data-action="supprimer" title="Supprimer la série">✕</button>
        </span>
        <span class="resume-serie" id="resume-serie-${i}"></span>
      </div>`;
    }).join("") || `<p class="vide">Aucune série : ajoutez-en une.</p>`;
  }

  function toutDessiner() {
    dessinerCompetition();
    dessinerSeries();
    recalculer();
  }

  // Saisie : la valeur est rangée dans `config`, puis recalcul (sans redessiner le champ en cours de saisie).
  $("#form-echeancier").addEventListener("input", (ev) => {
    const champ = ev.target;
    const valeur = champ.type === "checkbox" ? champ.checked : champ.type === "number" ? (champ.value === "" ? "" : Number(champ.value)) : champ.value;
    const ligneJour = champ.closest("[data-jour]"), ligneSerie = champ.closest("[data-serie]");
    if (ligneJour) {
      config.jours[Number(ligneJour.dataset.jour)][champ.dataset.champ] = valeur;
    } else if (ligneSerie) {
      const s = config.series[Number(ligneSerie.dataset.serie)];
      const numerique = ["taillePoule", "sortants", "jourDebut", "jourFin"].includes(champ.dataset.champ);
      s[champ.dataset.champ] = numerique ? Number(valeur) : valeur;
      if (champ.dataset.champ === "format" || champ.dataset.champ === "jourDebut") {
        if (s.jourFin < s.jourDebut) s.jourFin = s.jourDebut;
        dessinerSeries();
      }
    } else {
      switch (champ.id) {
        case "ech-niveau": {
          config.niveau = valeur;
          delete config.dureeSimple;
          delete config.dureeDouble;
          dessinerCompetition();
          break;
        }
        case "ech-duree-simple": config.dureeSimple = valeur; break;
        case "ech-duree-double": config.dureeDouble = valeur; break;
        case "ech-type": config.type = valeur; break;
        case "ech-repos": config.repos = valeur; break;
        case "ech-marge": config.marge = valeur; break;
        case "ech-marge-finales": config.margeFinales = valeur; break;
        case "ech-attente-max": config.attenteMax = valeur; break;
        case "ech-nb-jours": {
          const n = Number(valeur);
          while (config.jours.length < n) config.jours.push(nouveauJour(config.jours.at(-1)));
          config.jours.length = n;
          for (const s of config.series) {
            s.jourDebut = Math.min(s.jourDebut, n - 1);
            s.jourFin = Math.min(Math.max(s.jourFin, s.jourDebut), n - 1);
          }
          toutDessiner();
          return;
        }
      }
    }
    recalculerBientot();
  });
  $("#ech-series").addEventListener("click", (ev) => {
    const bouton = ev.target.closest("[data-action]");
    if (!bouton) return;
    const i = Number(bouton.closest("[data-serie]").dataset.serie);
    if (bouton.dataset.action === "supprimer") config.series.splice(i, 1);
    else config.series.splice(i + 1, 0, { ...structuredClone(config.series[i]), nom: `${config.series[i].nom} (copie)` });
    dessinerSeries();
    recalculer();
  });
  $("#ech-ajouter").addEventListener("click", () => {
    config.series.push(nouvelleSerie(config.series.length));
    dessinerSeries();
    recalculer();
    const champs = document.querySelectorAll(".ligne-serie [data-champ=nom]");
    champs[champs.length - 1]?.select();
  });
  $("#ech-exemple").addEventListener("click", () => { config = structuredClone(EXEMPLE); toutDessiner(); });
  $("#ech-vider").addEventListener("click", () => {
    if (!confirm("Effacer toutes les séries et revenir aux réglages par défaut ?")) return;
    config = { ...structuredClone(EXEMPLE), series: [] };
    toutDessiner();
  });
  $("#ech-imprimer").addEventListener("click", () => window.print());

  /* ---------- propositions (application ou IA) ---------- */

  let proposition = null;

  function resumeVerif(r) {
    return {
      horaire: r.faisable ? "✅ passe" : "❌ ne passe pas",
      rgc: r.conforme ? "✅ conforme" : `⚠️ ${r.erreurs.filter((e) => e.nature !== "horaire").length} point(s)`,
      fins: r.jours.map((j) => j.finEstimee || "—").join(" · "),
      attente: `${E.enDuree(r.attente.moyenne)} / ${E.enDuree(r.attente.max)}`,
      cumul: r.jours.map((j) => j.cumulJoueur).join(" · "),
    };
  }

  function afficherProposition(source, nouvelle, explication = "") {
    const zone = $("#ech-proposition");
    const avant = resumeVerif(E.verifier(config)), apres = resumeVerif(E.verifier(nouvelle));
    const diffs = E.differences(config, nouvelle).filter((d) => d.changes.length);
    proposition = nouvelle;
    zone.hidden = false;
    zone.innerHTML = `<h2>Proposition — ${echapper(source)}</h2>
      ${explication ? `<p class="explication-ia">${echapper(explication)}</p>` : ""}
      ${diffs.length ? `<ul class="changements">${diffs.map((d) => `<li><strong>${echapper(d.nom)}</strong> : ${d.changes.map(echapper).join(" ; ")}</li>`).join("")}</ul>`
        : `<p class="vide">Aucun changement : votre saisie est déjà la meilleure organisation trouvée.</p>`}
      <div class="tableau-defilant"><table class="comparaison"><thead><tr><th></th><th>Actuel</th><th>Proposé</th></tr></thead><tbody>
        <tr><td>Horaire</td><td>${avant.horaire}</td><td>${apres.horaire}</td></tr>
        <tr><td>RGC</td><td>${avant.rgc}</td><td>${apres.rgc}</td></tr>
        <tr><td>Fin estimée (par jour)</td><td>${avant.fins}</td><td>${apres.fins}</td></tr>
        <tr><td>Attente entre deux matchs (moyenne / max)</td><td>${avant.attente}</td><td>${apres.attente}</td></tr>
        <tr><td>Matchs max par joueur et par jour*</td><td>${avant.cumul}</td><td>${apres.cumul}</td></tr>
      </tbody></table></div>
      <p class="note">* Pour un joueur inscrit dans un tableau de chaque discipline jouée ce jour-là et qui va jusqu'en finale.</p>
      <div class="actions-reglages">
        ${diffs.length ? `<button type="button" class="bouton principal" data-proposition="appliquer">Appliquer la proposition</button>` : ""}
        <button type="button" class="bouton" data-proposition="ignorer">${diffs.length ? "Ignorer" : "Fermer"}</button>
      </div>`;
    zone.scrollIntoView({ block: "nearest" });
  }

  function calculEnCours(source) {
    const zone = $("#ech-proposition");
    zone.hidden = false;
    zone.innerHTML = `<h2>Proposition — ${echapper(source)}</h2><p class="attente">Calcul en cours…</p>`;
  }

  $("#ech-repartir").addEventListener("click", () => {
    calculEnCours("répartition des séries sur les jours");
    setTimeout(() => afficherProposition("répartition des séries sur les jours", E.repartirJours(config).config), 30);
  });
  $("#ech-proposer").addEventListener("click", () => {
    calculEnCours("échéancier proposé par l'application");
    setTimeout(() => afficherProposition("échéancier proposé par l'application", E.proposer(config).config), 30);
  });
  $("#ech-proposer-ia").addEventListener("click", async () => {
    const source = "échéancier proposé par l'IA";
    if (typeof apiIA === "undefined" || !etat.ia || !(etat.ia.modeles || []).length) {
      $("#ech-proposition").hidden = false;
      $("#ech-proposition").innerHTML = `<h2>Proposition — ${source}</h2>
        <p class="vide">Aucune IA configurée. Choisissez un fournisseur (Gemini, Mistral, Ollama…) dans « Réglages IA »,
        onglet « Question en direct », puis réessayez. Sans IA, « ✨ Proposer un échéancier » fonctionne hors ligne.</p>
        <div class="actions-reglages"><button type="button" class="bouton principal" data-proposition="reglages">Ouvrir les réglages IA</button>
        <button type="button" class="bouton" data-proposition="ignorer">Fermer</button></div>`;
      return;
    }
    calculEnCours(source);
    try {
      const r = await apiIA.echeancier(E.messageIA(config));
      const lu = E.lirePropositionIA(config, r.reponse);
      afficherProposition(`${source} (${r.fournisseur || ""} · ${r.modele || ""})`, lu.config,
        lu.explication + " — Proposition vérifiée par l'application ci-dessous : contrôlez-la avant de l'appliquer.");
    } catch (e) {
      $("#ech-proposition").innerHTML = `<h2>Proposition — ${source}</h2><p class="vide">L'IA n'a pas pu proposer d'échéancier : ${echapper(e.message || String(e))}</p>
        <div class="actions-reglages"><button type="button" class="bouton" data-proposition="ignorer">Fermer</button></div>`;
    }
  });
  $("#ech-proposition").addEventListener("click", (ev) => {
    const action = ev.target.closest("[data-proposition]")?.dataset.proposition;
    if (!action) return;
    if (action === "appliquer" && proposition) {
      config = proposition;
      toutDessiner();
    }
    if (action === "reglages") {
      afficherOnglet("questions");
      $("#reglages-ia").hidden = false;
      $("#ia-fournisseur").focus();
    }
    proposition = null;
    $("#ech-proposition").hidden = true;
  });

  /* ---------- résultats ---------- */

  let minuteur = null;
  function recalculerBientot() {
    clearTimeout(minuteur);
    minuteur = setTimeout(recalculer, 200);
  }

  const lienRef = (ref) => (ref ? ` <a class="lien ref-rgc" data-doc="${echapper(ref.doc)}" data-page="${ref.page}">${echapper(ref.art)}</a>` : "");
  const nomJour = (d) => `Jour ${d + 1}`;

  function recalculer() {
    enregistrer();
    const r = E.verifier(config);
    const zone = $("#ech-resultats");

    // Résumés sous chaque série
    r.series.forEach((s, i) => {
      const el = document.getElementById(`resume-serie-${i}`);
      if (el) el.textContent = s.resume ? `${s.resume} · ${s.nbMatchs} matchs · jusqu'à ${s.maxMatchsJoueur} matchs par joueur` : "";
    });

    let html = `<div class="verdicts">
      <div class="verdict ${r.faisable ? "ok" : "ko"}"><span class="icone">${r.faisable ? "✅" : "❌"}</span>
        <div><strong>Horaire : ${r.faisable ? "ça passe" : "ça ne passe pas"}</strong>
        <span>${r.totalMatchs} matchs${r.jours.length ? ` · fin estimée ${r.jours.map((j) => `${nomJour(j.numero - 1)} ${j.finEstimee || "—"}`).join(", ")}` : ""}</span></div></div>
      <div class="verdict ${r.attente.max <= r.parametres.attenteMax ? "ok" : "ko"}"><span class="icone">${r.attente.max <= r.parametres.attenteMax ? "✅" : "⏳"}</span>
        <div><strong>Attente des joueurs : ${E.enDuree(r.attente.max)} au plus</strong>
        <span>${E.enDuree(r.attente.moyenne)} en moyenne entre deux matchs · objectif ${E.enDuree(r.parametres.attenteMax)}</span></div></div>
      <div class="verdict ${r.conforme ? "ok" : "ko"}"><span class="icone">${r.conforme ? "✅" : "⚠️"}</span>
        <div><strong>RGC : ${r.conforme ? "conforme" : `${r.erreurs.filter((e) => e.nature !== "horaire").length} point(s) non conforme(s)`}</strong>
        <span>formats, poules, sortants, horaires, repos, 8 matchs par jour</span></div></div>
    </div>`;

    const liste = (elements, classe) => elements.length
      ? `<ul class="messages ${classe}">${elements.map((e) => `<li>${echapper(e.texte)}${lienRef(e.ref)}</li>`).join("")}</ul>` : "";
    html += liste(r.erreurs, "erreurs") + liste(r.alertes.filter((a) => !a.info), "alertes") + liste(r.alertes.filter((a) => a.info), "infos");

    if (r.jours.length) {
      html += `<h2>Par jour</h2><div class="tableau-defilant"><table><thead><tr><th>Jour</th><th>Plage</th><th>Terrains</th><th>Matchs</th>
        <th>Fin estimée</th><th>Limite RGC</th><th>Occupation</th><th>Matchs / joueur*</th></tr></thead><tbody>` +
        r.jours.map((j) => `<tr><td>${nomJour(j.numero - 1)}</td><td>${j.debut} – ${j.fin}</td><td>${j.terrains}</td><td>${j.matchs}</td>
          <td><strong>${j.finEstimee || "—"}</strong></td><td>${j.limite || "23:00 (début)"}</td>
          <td><span class="barre-occupation"><span style="width:${Math.min(100, j.occupation)}%"></span></span> ${j.occupation} %</td>
          <td class="${j.cumulJoueur > 8 ? "rouge" : ""}">${j.cumulJoueur}</td></tr>`).join("") +
        `</tbody></table></div><p class="note">* Au plus, pour un joueur inscrit dans un tableau de chaque discipline jouée ce jour-là et qui va jusqu'en finale.</p>`;
    }

    if (r.series.length) {
      html += `<h2>Par série</h2><div class="tableau-defilant"><table><thead><tr><th>Série</th><th>Format</th><th>Matchs</th>
        <th>Max / joueur</th><th>1er match</th><th>Fin</th><th>Attente moy. / max</th><th>État</th></tr></thead><tbody>` +
        r.series.map((s, i) => `<tr><td><span class="pastille" style="background:${COULEURS[i % COULEURS.length]}"></span>${echapper(s.nom)}</td>
          <td>${echapper(s.resume || E.FORMATS[s.format] || "")}</td><td>${s.nbMatchs || 0}</td><td>${s.maxMatchsJoueur}</td>
          <td>${s.premierMatch ? `${nomJour(s.premierMatch.jour)} ${s.premierMatch.heure}` : "—"}</td>
          <td>${s.fin ? `${nomJour(s.fin.jour)} ${s.fin.heure}` : "—"}</td>
          <td class="${(s.attente?.max || 0) > r.parametres.attenteMax ? "rouge" : ""}">${s.attente ? `${E.enDuree(s.attente.moyenne)} / ${E.enDuree(s.attente.max)}` : "—"}</td>
          <td>${s.erreurs.length || s.nonPlaces ? "❌" : s.alertes.length ? "⚠️" : "✅"}</td></tr>`).join("") + `</tbody></table></div>`;
    }

    // Échéancier publiable : début de chaque tour, jour par jour.
    const tours = r.series.flatMap((s, i) => (s.tours || []).map((t) => ({ ...t, serie: s.nom, i })));
    if (tours.length) {
      html += `<h2>Échéancier indicatif (début de chaque tour)</h2><div class="echeancier-jours">`;
      for (let d = 0; d < r.jours.length; d++) {
        const duJour = tours.filter((t) => t.jour === d).sort((a, b) => a.debut.localeCompare(b.debut) || a.i - b.i);
        if (!duJour.length) continue;
        html += `<div class="carte"><h3>${nomJour(d)}</h3><table class="table-tours"><tbody>` + duJour.map((t) =>
          `<tr><td class="heure">${t.debut}</td><td><span class="pastille" style="background:${COULEURS[t.i % COULEURS.length]}"></span>${echapper(t.serie)}</td>
           <td>${echapper(t.libelle)}</td><td class="discret">${t.matchs} match${t.matchs > 1 ? "s" : ""} · fin ${t.fin}</td></tr>`).join("") + `</tbody></table></div>`;
      }
      html += `</div><p class="note">Rappel RGC 3.3.1.2 : l'horaire est indicatif, les matchs peuvent être appelés jusqu'à 60 minutes en avance,
        et un joueur absent 5 minutes après l'appel peut être déclaré forfait.</p>`;
    }

    // Détail match par match (feuille de programmation)
    if (r.matchs.length) {
      html += `<details class="detail-matchs"><summary>Détail des ${r.matchs.length} matchs (heure, terrain, rencontre)</summary>`;
      for (let d = 0; d < r.jours.length; d++) {
        const du = r.matchs.filter((m) => m.jour === d).sort((a, b) => a.debutMin - b.debutMin || a.terrain - b.terrain);
        if (!du.length) continue;
        html += `<h3>${nomJour(d)}</h3><div class="tableau-defilant"><table class="table-tours"><thead><tr><th>Heure</th><th>Terrain</th><th>Série</th><th>Tour</th><th>Rencontre</th></tr></thead><tbody>` +
          du.map((m) => `<tr><td class="heure">${m.debut}</td><td>T${m.terrain + 1}</td><td><span class="pastille" style="background:${COULEURS[m.serie % COULEURS.length]}"></span>${echapper(r.series[m.serie].nom)}</td>
            <td>${echapper(m.libelle)}</td><td class="discret">${echapper(m.rencontre || "")}</td></tr>`).join("") + `</tbody></table></div>`;
      }
      html += `</details>`;
    }

    // Occupation des terrains (diagramme)
    if (r.matchs.length) {
      html += `<h2>Occupation des terrains</h2>`;
      r.parametres.jours.forEach((j, d) => {
        const du = r.matchs.filter((m) => m.jour === d);
        if (!du.length) return;
        const debut = j.debut, fin = Math.max(j.fin, ...du.map((m) => m.finMin));
        const pos = (m) => (100 * (m - debut)) / (fin - debut);
        const heures = [];
        for (let h = Math.ceil(debut / 60) * 60; h < fin - 20; h += 60) heures.push(h);
        html += `<div class="gantt"><div class="gantt-titre">${nomJour(d)}</div><div class="gantt-corps">
          <div class="gantt-echelle">${heures.map((h) => `<span style="left:${pos(h)}%">${Math.floor(h / 60)} h</span>`).join("")}</div>` +
          Array.from({ length: j.terrains }, (_, t) => `<div class="gantt-ligne"><span class="gantt-terrain">T${t + 1}</span><div class="gantt-piste">` +
            du.filter((m) => m.terrain === t).map((m) => `<span class="gantt-match${m.phase === "ed" ? " ed" : ""}" style="left:${pos(m.debutMin)}%;width:${pos(m.finMin) - pos(m.debutMin)}%;background:${COULEURS[m.serie % COULEURS.length]}"
              title="${echapper(`${r.series[m.serie].nom} — ${m.libelle} : ${m.debut} → ${m.fin}`)}"></span>`).join("") +
            `</div></div>`).join("") + `</div></div>`;
      });
    }
    zone.innerHTML = html;
  }

  $("#ech-resultats").addEventListener("click", (ev) => {
    const lien = ev.target.closest("a[data-doc]");
    if (lien) ouvrirDepuisQuestion(lien.dataset.doc, Number(lien.dataset.page), "");
  });

  toutDessiner();
})();
