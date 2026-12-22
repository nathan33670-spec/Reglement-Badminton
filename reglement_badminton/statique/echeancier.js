/* Vérification d'un échéancier de compétition (tournoi individuel) selon le RGC FFBaD.
 *
 * Entrée : jours (horaires, terrains), séries (discipline, inscrits, format, jours),
 * paramètres (durées moyennes de l'annexe 7, temps de repos, marges).
 * Sortie : conformité au RGC (formats, poules, sortants, horaires, 8 matchs par jour)
 * et faisabilité horaire, obtenue en programmant tous les matchs sur les terrains
 * (ordonnancement glouton : chemin critique d'abord, temps de repos et ordre des tours respectés).
 *
 * Calcul indépendant de l'interface (testé avec Node : tests/test_echeancier.py).
 */
"use strict";

(function (global) {
  // RGC annexe 7 : durées moyennes indicatives (borne haute de la fourchette, par prudence).
  const DUREES_A07 = {
    national: { nom: "National", simple: 33, double: 37 },
    regional: { nom: "Régional", simple: 30, double: 33 },
    departemental: { nom: "Départemental", simple: 26, double: 26 },
    promotion: { nom: "Promotion", simple: 22, double: 22 },
  };
  const DISCIPLINES = {
    SH: { nom: "Simple hommes", type: "simple" },
    SD: { nom: "Simple dames", type: "simple" },
    SI: { nom: "Simple intergenres", type: "simple" },
    DH: { nom: "Double hommes", type: "double" },
    DD: { nom: "Double dames", type: "double" },
    DI: { nom: "Double intergenres", type: "double" },
    DX: { nom: "Double mixte", type: "mixte" },
  };
  const FORMATS = {
    ED: "Élimination directe",
    PO: "Poule unique",
    POED: "Poules + élim. directe",
  };
  const TYPES_COMPETITION = {
    ligue: { nom: "Limitée aux joueurs d'une seule ligue", fin: 21 * 60 },
    ouverte: { nom: "Ouverte aux joueurs d'autres ligues", fin: 19 * 60 },
    jeunes: { nom: "Pour des jeunes de moins de 18 ans", fin: 19 * 60 },
  };
  // Références (document, page) pour ouvrir le texte depuis les résultats.
  const REF = {
    horaires: { doc: "GUI03.01", page: 6, art: "RGC 2.16" },
    minimum: { doc: "GUI03.01", page: 10, art: "RGC 3.2.1.2" },
    sortants: { doc: "GUI03.01", page: 10, art: "RGC 3.2.2.3" },
    complet: { doc: "GUI03.01", page: 10, art: "RGC 3.2.2.4" },
    poules: { doc: "GUI03.01", page: 10, art: "RGC 3.2.2.5" },
    formats: { doc: "GUI03.01A12", page: 1, art: "RGC annexe 12" },
    durees: { doc: "GUI03.01A07", page: 1, art: "RGC annexe 7" },
    programmation: { doc: "GUI03.01", page: 13, art: "RGC 3.3.1.3" },
    tours: { doc: "GUI03.01", page: 13, art: "RGC 3.3.1.4" },
  };

  const enMinutes = (h) => {
    const [a, b] = String(h || "0:0").split(":").map(Number);
    return (a || 0) * 60 + (b || 0);
  };
  const enHeure = (m) => {
    m = Math.round(m);
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };
  const puissanceDe2 = (n) => n >= 1 && (n & (n - 1)) === 0;
  const pluriel = (n, mot, motPluriel = mot + "s") => `${n} ${n > 1 ? motPluriel : mot}`;

  /** Répartition en poules de 3 à 6, d'écart au plus 1, 10 poules au plus (RGC 3.2.2.5, annexe 12),
   *  au plus près de la taille souhaitée ; les plus petites poules d'abord (têtes de série). */
  function repartirPoules(n, taille) {
    let meilleur = null;
    for (let k = 2; k <= 10; k++) {
      const petit = Math.floor(n / k), grandes = n % k;
      if (petit < 3 || (grandes ? petit + 1 : petit) > 6) continue;
      const ecart = Math.abs(n / k - taille);
      if (!meilleur || ecart < meilleur.ecart - 1e-9) meilleur = { k, ecart };
    }
    if (!meilleur) return null;
    const k = meilleur.k, petit = Math.floor(n / k), grandes = n % k;
    return Array.from({ length: k }, (_, i) => (i < k - grandes ? petit : petit + 1));
  }

  function decrirePoules(tailles) {
    const compte = new Map();
    for (const t of tailles) compte.set(t, (compte.get(t) || 0) + 1);
    return [...compte].map(([t, n]) => `${pluriel(n, "poule")} de ${t}`).join(" et ");
  }

  /** Tours d'une poule (méthode du cercle) : chaque tour = liste de rencontres [a, b]. */
  function toursPoule(s) {
    let rot = Array.from({ length: s }, (_, i) => i);
    if (s % 2) rot.push(null);
    const n = rot.length, tours = [];
    for (let r = 0; r < n - 1; r++) {
      const tour = [];
      for (let i = 0; i < n / 2; i++) {
        const a = rot[i], b = rot[n - 1 - i];
        if (a !== null && b !== null) tour.push([a, b]);
      }
      tours.push(tour);
      rot = [rot[0], rot[n - 1], ...rot.slice(1, n - 1)];
    }
    return tours;
  }

  function nomTourED(nominal) {
    if (nominal === 1) return "Finale";
    if (nominal === 2) return "Demi-finales";
    if (nominal === 4) return "Quarts de finale";
    return `${nominal}es de finale`;
  }

  /** Suggestions de formats de poules qui donnent un tableau final complet (RGC 3.2.2.4). */
  function suggestionsComplet(n) {
    const vues = new Set(), r = [];
    for (const sortants of [1, 2]) {
      for (const taille of [3, 4, 5, 6]) {
        const poules = repartirPoules(n, taille);
        if (!poules || !puissanceDe2(poules.length * sortants)) continue;
        const texte = `${decrirePoules(poules)}, ${pluriel(sortants, "sortant")} → tableau de ${poules.length * sortants}`;
        if (!vues.has(texte)) { vues.add(texte); r.push({ texte, taille, sortants }); }
      }
    }
    return r;
  }

  /** Contrôle d'une série et génération de ses matchs. */
  function preparerSerie(s, index, p, matchs) {
    const n = Math.floor(Number(s.inscrits) || 0);
    const discipline = DISCIPLINES[s.discipline] || DISCIPLINES.SH;
    const nbJours = p.jours.length;
    const jourMin = Math.min(Math.max(0, Number(s.jourDebut) || 0), nbJours - 1);
    const jourMax = Math.min(Math.max(jourMin, Number(s.jourFin ?? jourMin) || 0), nbJours - 1);
    const r = {
      index, nom: s.nom || `Série ${index + 1}`, discipline: s.discipline, type: discipline.type, inscrits: n,
      format: s.format, jourMin, jourMax, poules: [], qualifies: 0, resume: "", erreurs: [], alertes: [], suggestions: [],
      maxMatchsJoueur: 0, ids: [],
    };
    const erreur = (texte, ref) => r.erreurs.push({ texte, ref });
    const alerte = (texte, ref) => r.alertes.push({ texte, ref });
    const base = discipline.type === "simple" ? p.dureeSimple : p.dureeDouble;
    const duree = (finale) => base * (1 + (p.marge + (finale ? p.margeFinales : 0)) / 100);

    if (n < 2) {
      erreur("Indiquez au moins 2 inscrits.", null);
      return r;
    }
    let entrantsED = 0;
    if (s.format === "ED") {
      if (n < 8) erreur(`${n} inscrits : un tableau à élimination directe demande en principe au moins 8 joueurs/paires.`, REF.minimum);
      entrantsED = n;
      r.resume = `Élimination directe, ${n} entrants`;
    } else if (s.format === "PO") {
      if (n < 3) erreur("Une poule unique demande au moins 3 joueurs/paires.", REF.minimum);
      if (n > 7) erreur(`Poule unique de ${n} : l'annexe 12 limite la poule unique à 7 joueurs/paires.`, REF.formats);
      r.poules = [n];
      r.resume = `Poule unique de ${n}`;
    } else {
      const sortants = Number(s.sortants) === 2 ? 2 : 1;
      if (![1, 2].includes(Number(s.sortants))) erreur("Le nombre de qualifiés par poule est de 1 ou 2.", REF.sortants);
      if (n < 6) erreur(`${n} inscrits : des phases éliminatoires en poules demandent en principe au moins 6 joueurs/paires.`, REF.minimum);
      if (n >= 33) erreur(`${n} inscrits : à partir de 33 joueurs/paires, l'élimination directe est obligatoire.`, REF.formats);
      const poules = n >= 6 ? repartirPoules(n, Number(s.taillePoule) || 4) : null;
      if (!poules) {
        if (n >= 6) erreur(`Impossible de former des poules de 3 à 6 d'écart au plus 1 (10 poules au plus) avec ${n} inscrits.`, REF.poules);
        return r;
      }
      r.poules = poules;
      r.qualifies = entrantsED = poules.length * sortants;
      r.resume = `${decrirePoules(poules)}, ${pluriel(sortants, "sortant")} par poule → tableau final de ${entrantsED}`;
      if (Math.max(...poules) !== Number(s.taillePoule)) {
        alerte(`Poules de ${s.taillePoule} impossibles avec ${n} inscrits : ${decrirePoules(poules)} retenues.`, REF.poules);
      }
      if (!puissanceDe2(entrantsED)) {
        r.suggestions = suggestionsComplet(n);
        alerte(`Tableau final de ${entrantsED} : il n'est pas « complet » (2, 4, 8, 16…), il faudra des exemptions.` +
          (r.suggestions.length ? ` Formats complets possibles : ${r.suggestions.map((x) => x.texte).join(" ; ")}.` : ""), REF.complet);
      }
    }
    if (n >= 33 && s.format === "PO") erreur("À partir de 33 joueurs/paires, l'élimination directe est obligatoire.", REF.formats);

    // --- matchs de poule ---
    const idsPoules = [];
    r.poules.forEach((taille, numero) => {
      toursPoule(taille).forEach((tour, t) => {
        for (const [a, b] of tour) {
          const m = {
            id: matchs.length, serie: index, phase: "poule", libelle: r.poules.length > 1 ? `Poules — tour ${t + 1}` : `Poule — tour ${t + 1}`,
            ordre: t, joueurs: [`${index}/${numero}/${a}`, `${index}/${numero}/${b}`], deps: [], duree: duree(false),
            jourMin, jourMax, poule: numero,
          };
          matchs.push(m);
          idsPoules.push(m.id);
          r.ids.push(m.id);
        }
      });
    });
    r.maxMatchsJoueur = r.poules.length ? Math.max(...r.poules) - 1 : 0;

    // --- tableau à élimination directe ---
    if (entrantsED >= 2) {
      const R = Math.ceil(Math.log2(entrantsED)), P = 2 ** R;
      let precedent = [];
      for (let k = 1; k <= R; k++) {
        const nominal = P / 2 ** k;
        const nombre = k === 1 ? entrantsED - P / 2 : nominal;
        const finale = k >= R - 1;
        const tour = [];
        for (let i = 0; i < nombre; i++) {
          let deps;
          if (k === 1) deps = [];
          else if (k === 2) deps = precedent.filter((_, j) => j % nombre === i); // exemptions réparties
          else deps = [precedent[2 * i], precedent[2 * i + 1]].filter((x) => x !== undefined);
          const m = {
            id: matchs.length, serie: index, phase: "ed", libelle: nomTourED(nominal), ordre: 100 + k,
            joueurs: [], deps: [...deps, ...idsPoules], duree: duree(finale), jourMin, jourMax,
          };
          matchs.push(m);
          tour.push(m.id);
          r.ids.push(m.id);
        }
        precedent = tour;
      }
      r.maxMatchsJoueur += R;
      r.toursED = R;
    }
    if (r.maxMatchsJoueur > 8 && jourMin === jourMax) {
      erreur(`Un joueur peut disputer ${r.maxMatchsJoueur} matchs dans cette série sur une seule journée : 8 au plus par jour.`, REF.horaires);
    }
    return r;
  }

  /** Programme les matchs sur les terrains, jour par jour (temps en minutes absolues : jour × 1440 + heure). */
  function programmer(matchs, p) {
    // Chemin critique : durée restante la plus longue à partir de chaque match.
    const suivants = matchs.map(() => []);
    for (const m of matchs) for (const d of m.deps) suivants[d].push(m.id);
    for (let i = matchs.length - 1; i >= 0; i--) {
      const m = matchs[i];
      m.niveau = m.duree + Math.max(0, ...suivants[i].map((s) => matchs[s].niveau));
    }
    const dispo = new Map(); // joueur de poule -> fin de son dernier match
    // Avancement : rang du tour dans sa série (0 = premier tour, 1 = finale). Les séries avancent
    // ensemble, tour par tour (RGC 3.3.1.3 et 3.3.1.4) ; à avancement égal, le chemin critique d'abord.
    const ordres = new Map();
    for (const m of matchs) {
      if (!ordres.has(m.serie)) ordres.set(m.serie, new Set());
      ordres.get(m.serie).add(m.ordre);
    }
    const rangs = new Map([...ordres].map(([serie, o]) => [serie, [...o].sort((a, b) => a - b)]));
    for (const m of matchs) {
      const liste = rangs.get(m.serie);
      m.avancement = liste.length > 1 ? liste.indexOf(m.ordre) / (liste.length - 1) : 0;
    }
    const priorite = (a, b) => a.jourMax - b.jourMax || a.avancement - b.avancement || b.niveau - a.niveau || a.serie - b.serie || a.id - b.id;

    p.jours.forEach((jour, d) => {
      const debut = d * 1440 + jour.debut, fin = d * 1440 + jour.fin;
      const terrains = Array(Math.max(0, jour.terrains)).fill(debut);
      if (!terrains.length) return;
      const pret = (m) => Math.max(debut, ...m.deps.map((x) => matchs[x].fin + p.repos),
        ...m.joueurs.map((j) => (dispo.has(j) ? dispo.get(j) + p.repos : debut)));
      for (;;) {
        let c = 0;
        for (let i = 1; i < terrains.length; i++) if (terrains[i] < terrains[c]) c = i;
        const t = terrains[c];
        if (t >= fin) break;
        const candidats = matchs.filter((m) => !m.place && d >= m.jourMin && d <= m.jourMax && m.deps.every((x) => matchs[x].place));
        if (!candidats.length) break;
        const prets = candidats.filter((m) => pret(m) <= t + 1e-9 && t + m.duree <= fin + 1e-9);
        if (!prets.length) {
          const prochain = Math.min(...candidats.map(pret).filter((x) => x > t + 1e-9));
          terrains[c] = Number.isFinite(prochain) && prochain < fin ? prochain : Infinity;
          continue;
        }
        prets.sort(priorite);
        const m = prets[0];
        Object.assign(m, { place: true, jour: d, debut: t - d * 1440, fin: t + m.duree, terrain: c });
        m.finJour = m.debut + m.duree;
        terrains[c] = t + m.duree;
        for (const j of m.joueurs) dispo.set(j, t + m.duree);
      }
    });
  }

  /** Point d'entrée : vérifie la compétition décrite par `config`. */
  function verifier(config) {
    const niveau = DUREES_A07[config.niveau] || DUREES_A07.departemental;
    const p = {
      jours: (config.jours || []).map((j) => ({
        debut: enMinutes(j.debut), fin: enMinutes(j.fin), terrains: Math.max(0, Math.floor(Number(j.terrains) || 0)), veilleFerie: !!j.veilleFerie,
      })),
      dureeSimple: Number(config.dureeSimple) || niveau.simple,
      dureeDouble: Number(config.dureeDouble) || niveau.double,
      repos: Number(config.repos ?? 20),
      marge: Number(config.marge ?? 10),
      margeFinales: Number(config.margeFinales ?? 10),
      type: TYPES_COMPETITION[config.type] ? config.type : "ouverte",
    };
    const erreurs = [], alertes = [];
    const erreur = (texte, ref, nature = "rgc") => erreurs.push({ texte, ref, nature });
    const alerte = (texte, ref) => alertes.push({ texte, ref });

    if (!p.jours.length) erreur("Ajoutez au moins un jour de compétition.", null, "horaire");
    if (p.repos < 20) erreur(`Temps de repos de ${p.repos} min : il doit être compris entre 20 et 30 minutes (réduction seulement à la demande du joueur ou avec moins de points par set).`, REF.horaires);
    if (p.repos > 30) alerte(`Temps de repos de ${p.repos} min : le RGC prévoit 20 à 30 minutes (le juge-arbitre peut accorder plus).`, REF.horaires);
    p.jours.forEach((j, d) => {
      if (j.fin <= j.debut) erreur(`Jour ${d + 1} : l'heure de fin doit être après l'heure de début.`, null, "horaire");
      if (j.terrains < 1) erreur(`Jour ${d + 1} : indiquez au moins un terrain.`, null, "horaire");
      if (j.debut < 8 * 60) alerte(`Jour ${d + 1} : début à ${enHeure(j.debut)}, aucun match ne doit débuter avant 8 h 00 sauf décision exceptionnelle du juge-arbitre.`, REF.horaires);
    });
    if (erreurs.some((e) => e.nature === "horaire")) {
      return { faisable: false, conforme: false, erreurs, alertes, series: [], jours: [], matchs: [], parametres: p };
    }

    const matchs = [];
    const series = (config.series || []).map((s, i) => preparerSerie(s, i, p, matchs));
    if (!series.length) erreur("Ajoutez au moins une série.", null, "horaire");
    programmer(matchs, p);

    // --- résultats par série ---
    for (const s of series) {
      const siens = s.ids.map((id) => matchs[id]);
      s.nbMatchs = siens.length;
      const nonPlaces = siens.filter((m) => !m.place);
      s.nonPlaces = nonPlaces.length;
      if (nonPlaces.length) {
        erreur(`${s.nom} : ${pluriel(nonPlaces.length, "match")} sur ${siens.length} ne trouvent pas de place d'ici la fin du jour ${s.jourMax + 1}.`, null, "horaire");
      }
      const places = siens.filter((m) => m.place);
      const dernier = places.reduce((a, m) => (!a || m.jour * 1440 + m.finJour > a.jour * 1440 + a.finJour ? m : a), null);
      s.fin = dernier ? { jour: dernier.jour, heure: enHeure(dernier.finJour) } : null;
      // Tours (échéancier publiable) : premier et dernier match de chaque tour.
      const tours = new Map();
      for (const m of places) {
        const cle = `${m.ordre}|${m.libelle}`;
        if (!tours.has(cle)) tours.set(cle, { libelle: m.libelle, ordre: m.ordre, matchs: 0, jours: new Set(), debut: Infinity, fin: 0 });
        const t = tours.get(cle);
        t.matchs++;
        t.jours.add(m.jour);
        t.debut = Math.min(t.debut, m.jour * 1440 + m.debut);
        t.fin = Math.max(t.fin, m.jour * 1440 + m.finJour);
      }
      s.tours = [...tours.values()].sort((a, b) => a.ordre - b.ordre).map((t) => ({
        libelle: t.libelle, matchs: t.matchs, jour: Math.floor(t.debut / 1440), debut: enHeure(t.debut % 1440),
        fin: enHeure(t.fin - Math.floor(t.debut / 1440) * 1440), surPlusieursJours: t.jours.size > 1,
      }));
      for (const t of s.tours) {
        if (t.surPlusieursJours) alerte(`${s.nom} : le tour « ${t.libelle} » est réparti sur plusieurs jours ; les matchs d'un même tour doivent être joués dans la même tranche horaire.`, REF.tours);
      }
      // Matchs par joueur et par jour (8 au plus) : joueur de la plus grande poule qui va en finale.
      s.matchsParJour = p.jours.map((_, d) => {
        let poule = 0;
        const parJoueur = new Map();
        for (const m of places) {
          if (m.jour !== d || m.phase !== "poule") continue;
          for (const j of m.joueurs) parJoueur.set(j, (parJoueur.get(j) || 0) + 1);
        }
        for (const v of parJoueur.values()) poule = Math.max(poule, v);
        const toursED = new Set(places.filter((m) => m.jour === d && m.phase === "ed").map((m) => m.ordre)).size;
        return poule + toursED;
      });
      s.matchsParJour.forEach((n, d) => {
        if (n > 8) erreur(`${s.nom} : un joueur pourrait disputer ${n} matchs le jour ${d + 1} dans cette seule série (8 au plus par jour).`, REF.horaires);
      });
      erreurs.push(...s.erreurs.map((e) => ({ ...e, texte: `${s.nom} : ${e.texte}`, nature: "rgc" })));
      alertes.push(...s.alertes.map((e) => ({ ...e, texte: `${s.nom} : ${e.texte}` })));
    }

    // --- résultats par jour ---
    const dernierJour = p.jours.length - 1;
    const jours = p.jours.map((j, d) => {
      const du = matchs.filter((m) => m.place && m.jour === d);
      const finEstimee = du.length ? Math.max(...du.map((m) => m.finJour)) : null;
      const dernierDebut = du.length ? Math.max(...du.map((m) => m.debut)) : null;
      const occupation = du.reduce((t, m) => t + m.duree, 0) / Math.max(1, j.terrains * (j.fin - j.debut));
      let limite = null;
      if (d === dernierJour && !j.veilleFerie) limite = TYPES_COMPETITION[p.type].fin;
      if (dernierDebut !== null && dernierDebut > 23 * 60) {
        erreur(`Jour ${d + 1} : un match débuterait à ${enHeure(dernierDebut)} ; aucun match ne doit débuter après 23 h 00.`, REF.horaires, "limite");
      }
      if (limite !== null && finEstimee !== null && finEstimee > limite) {
        erreur(`Jour ${d + 1} : fin estimée à ${enHeure(finEstimee)} ; une compétition « ${TYPES_COMPETITION[p.type].nom.toLowerCase()} » non suivie d'un jour férié ne doit pas se terminer après ${enHeure(limite)}.`, REF.horaires, "limite");
      } else if (limite !== null && j.fin > limite) {
        alerte(`Jour ${d + 1} : la plage saisie va jusqu'à ${enHeure(j.fin)}, au-delà de ${enHeure(limite)} autorisé pour le dernier jour.`, REF.horaires);
      }
      // Cumul sur plusieurs tableaux : un joueur inscrit en simple, double et mixte.
      const parType = { simple: 0, double: 0, mixte: 0 };
      for (const s of series) parType[s.type] = Math.max(parType[s.type], s.matchsParJour?.[d] || 0);
      const cumul = parType.simple + parType.double + parType.mixte;
      if (cumul > 8 && series.every((s) => (s.matchsParJour?.[d] || 0) <= 8)) {
        alerte(`Jour ${d + 1} : un joueur inscrit dans un tableau de chaque discipline jouée ce jour-là (${Object.entries(parType).filter(([, n]) => n).map(([t, n]) => `${t} : ${n}`).join(", ")}) pourrait disputer jusqu'à ${cumul} matchs ; 8 au plus par jour. Limitez le nombre de tableaux par joueur ou répartissez-les sur plusieurs jours.`, REF.horaires);
      }
      return {
        numero: d + 1, debut: enHeure(j.debut), fin: enHeure(j.fin), terrains: j.terrains, matchs: du.length,
        finEstimee: finEstimee !== null ? enHeure(finEstimee) : null, occupation: Math.round(100 * occupation),
        limite: limite !== null ? enHeure(limite) : null, cumulJoueur: cumul,
      };
    });

    const horaires = erreurs.filter((e) => e.nature === "horaire").length;
    alertes.push({ texte: `Durées retenues : ${p.dureeSimple} min en simple, ${p.dureeDouble} min en double, plus ${p.marge} % de marge (${p.marge + p.margeFinales} % pour les demi-finales et finales). L'échéancier reste indicatif et doit être mis à jour pendant la compétition.`, ref: REF.programmation, info: true });
    return {
      faisable: horaires === 0,                                        // tous les matchs trouvent une place
      conforme: !erreurs.some((e) => e.nature === "rgc" || e.nature === "limite"),
      erreurs, alertes, series, jours,
      matchs: matchs.filter((m) => m.place).map((m) => ({
        serie: m.serie, libelle: m.libelle, jour: m.jour, terrain: m.terrain, debut: enHeure(m.debut), fin: enHeure(m.finJour),
        debutMin: m.debut, finMin: m.finJour, phase: m.phase,
      })),
      totalMatchs: matchs.length, parametres: p,
    };
  }

  global.Echeancier = { verifier, repartirPoules, toursPoule, DUREES_A07, DISCIPLINES, FORMATS, TYPES_COMPETITION, REF, enHeure, enMinutes };
})(typeof window !== "undefined" ? window : globalThis);
