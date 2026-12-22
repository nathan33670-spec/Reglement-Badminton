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
  const enDuree = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, "0")}` : `${Math.round(m)} min`);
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
          const nbTours = toursPoule(taille).length;
          const m = {
            id: matchs.length, serie: index, phase: "poule", libelle: r.poules.length > 1 ? `Poules — tour ${t + 1}` : `Poule — tour ${t + 1}`,
            ordre: t, tours: nbTours, joueurs: [`${index}/${numero}/${a}`, `${index}/${numero}/${b}`], deps: [], duree: duree(false),
            jourMin, jourMax, poule: numero,
            rencontre: `${r.poules.length > 1 ? `Poule ${String.fromCharCode(65 + numero)} : ` : ""}joueur ${a + 1} contre joueur ${b + 1}`,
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
          else if (k === 2 && precedent.length < 2 * nombre) deps = precedent.filter((_, j) => j % nombre === i); // exemptions réparties
          else deps = [precedent[2 * i], precedent[2 * i + 1]].filter((x) => x !== undefined);
          const m = {
            id: matchs.length, serie: index, phase: "ed", libelle: nomTourED(nominal), ordre: 100 + k,
            joueurs: [], deps: [...deps, ...idsPoules], depsED: deps, duree: duree(finale), jourMin, jourMax,
            rencontre: nombre > 1 ? `${nomTourED(nominal).replace(/s$/, "").replace("Quarts de finale", "Quart de finale")} n° ${i + 1}` : nomTourED(nominal),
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

  /** Programme les matchs sur les terrains, jour par jour (temps en minutes absolues : jour × 1440 + heure).
   *
   * Règles de priorité, entre les matchs prêts (joueurs reposés, tours précédents terminés) :
   * 1. une série qui doit finir plus tôt (dernier jour possible) ;
   * 2. un match urgent : la série ne finirait pas dans la journée (marge du chemin critique < 30 min)
   *    ou ses joueurs attendent déjà depuis plus de 75 % de l'attente maximale visée ;
   * 3. une série déjà commencée plutôt qu'une nouvelle, tour par tour (RGC 3.3.1.4), en servant d'abord
   *    les joueurs qui attendent depuis le plus longtemps : chaque série se joue d'un bloc, deux ou trois
   *    séries en parallèle occupent les terrains pendant les temps de repos (RGC 3.3.1.3) ;
   * 4. sinon, la série au plus long chemin critique. */
  function programmer(matchs, p) {
    const suivants = matchs.map(() => []);
    for (const m of matchs) for (const d of m.deps) suivants[d].push(m.id);
    for (let i = matchs.length - 1; i >= 0; i--) {
      const m = matchs[i];
      const poule = m.phase === "poule" ? (m.tours - 1 - m.ordre) * (m.duree + p.repos) : 0;
      const apres = suivants[i].length ? p.repos + Math.max(...suivants[i].map((x) => matchs[x].niveau)) : 0;
      m.niveau = m.duree + poule + apres;
    }
    const dispo = new Map(); // joueur de poule -> fin de son dernier match
    // Avancement : rang du tour dans sa série (0 = premier tour, 1 = finale).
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

    p.jours.forEach((jour, d) => {
      const commencees = new Set(); // séries qui ont déjà joué aujourd'hui
      const attenteSerie = new Map();
      const debut = d * 1440 + jour.debut, fin = d * 1440 + jour.fin;
      const terrains = Array(Math.max(0, jour.terrains)).fill(debut);
      if (!terrains.length) return;
      const pret = (m) => Math.max(debut, ...m.deps.map((x) => matchs[x].fin + p.repos),
        ...m.joueurs.map((j) => (dispo.has(j) ? dispo.get(j) + p.repos : debut)));
      // Depuis quand les joueurs de ce match attendent-ils (aujourd'hui) ? -1 : ils n'ont pas encore joué.
      const attente = (m, t) => {
        let a = -1;
        if (m.phase === "poule") {
          for (const j of m.joueurs) if (dispo.has(j) && dispo.get(j) >= debut) a = Math.max(a, t - dispo.get(j));
        } else if (m.deps.length) {
          const fins = (m.depsED.length ? m.depsED : m.deps).map((x) => matchs[x].fin);
          const derniere = Math.max(...fins);
          if (derniere >= debut) a = t - derniere;
        }
        return a;
      };
      const cle = (m, t) => {
        const a = attente(m, t);
        const marge = fin - t - m.niveau;
        const urgent = marge < 30 || (a >= 0 && a >= 0.75 * p.attenteMax);
        const enCours = commencees.has(m.serie);
        return [m.jourMax, urgent ? 0 : 1, urgent ? (marge < 30 ? marge : -a) : 0,
          enCours ? 0 : 1, enCours ? -(attenteSerie.get(m.serie) ?? -1) : 0, enCours ? m.avancement : 0, -a, -m.niveau, m.serie, m.id];
      };
      const comparer = (x, y) => {
        for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i];
        return 0;
      };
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
        // Série dont un joueur attend depuis le plus longtemps.
        attenteSerie.clear();
        for (const x of prets) attenteSerie.set(x.serie, Math.max(attenteSerie.get(x.serie) ?? -1, attente(x, t)));
        let m = prets[0], meilleure = cle(m, t);
        for (const autre of prets.slice(1)) {
          const k = cle(autre, t);
          if (comparer(k, meilleure) < 0) { m = autre; meilleure = k; }
        }
        Object.assign(m, { place: true, jour: d, debut: t - d * 1440, fin: t + m.duree, terrain: c });
        m.finJour = m.debut + m.duree;
        terrains[c] = t + m.duree;
        for (const j of m.joueurs) dispo.set(j, t + m.duree);
        commencees.add(m.serie);
      }
    });
  }

  /** Attente des joueurs entre deux matchs d'une même journée (minutes) : liste des écarts. */
  function attentes(siens, matchs) {
    const ecarts = [];
    const parJoueur = new Map();
    for (const m of siens) {
      if (m.phase !== "poule") continue;
      for (const j of m.joueurs) {
        if (!parJoueur.has(j)) parJoueur.set(j, []);
        parJoueur.get(j).push(m);
      }
    }
    for (const liste of parJoueur.values()) {
      liste.sort((a, b) => a.fin - b.fin);
      for (let i = 1; i < liste.length; i++) if (liste[i].jour === liste[i - 1].jour) ecarts.push(liste[i].fin - liste[i].duree - liste[i - 1].fin);
    }
    // Fin de chaque poule, pour l'attente avant la phase finale.
    const finPoule = new Map();
    for (const m of siens) if (m.phase === "poule") finPoule.set(m.poule, Math.max(finPoule.get(m.poule) || 0, m.fin));
    const premiersED = siens.filter((m) => m.phase === "ed" && !m.depsED.length);
    for (const m of siens) {
      if (m.phase !== "ed") continue;
      const debut = m.fin - m.duree;
      for (const x of m.depsED) if (matchs[x].place && matchs[x].jour === m.jour) ecarts.push(debut - matchs[x].fin);
    }
    if (premiersED.length && finPoule.size) {
      const debutPhaseFinale = Math.min(...premiersED.map((m) => m.fin - m.duree));
      for (const f of finPoule.values()) {
        if (Math.floor(f / 1440) === Math.floor(debutPhaseFinale / 1440)) ecarts.push(debutPhaseFinale - f);
      }
    }
    return ecarts.filter((e) => e >= 0);
  }

  /** Paramètres numériques de la compétition. */
  function parametres(config) {
    const niveau = DUREES_A07[config.niveau] || DUREES_A07.departemental;
    return {
      jours: (config.jours || []).map((j) => ({
        debut: enMinutes(j.debut), fin: enMinutes(j.fin), terrains: Math.max(0, Math.floor(Number(j.terrains) || 0)), veilleFerie: !!j.veilleFerie,
      })),
      dureeSimple: Number(config.dureeSimple) || niveau.simple,
      dureeDouble: Number(config.dureeDouble) || niveau.double,
      repos: Number(config.repos ?? 20),
      marge: Number(config.marge ?? 10),
      margeFinales: Number(config.margeFinales ?? 10),
      attenteMax: Number(config.attenteMax) || 120,
      type: TYPES_COMPETITION[config.type] ? config.type : "ouverte",
    };
  }

  /** Point d'entrée : vérifie la compétition décrite par `config`. */
  function verifier(config) {
    const p = parametres(config);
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
      const ecarts = attentes(places, matchs);
      s.attente = {
        moyenne: ecarts.length ? Math.round(ecarts.reduce((a, b) => a + b, 0) / ecarts.length) : 0,
        max: ecarts.length ? Math.round(Math.max(...ecarts)) : 0,
      };
      s.ecarts = ecarts;
      const premier = places.reduce((a, m) => (!a || m.jour * 1440 + m.debut < a.jour * 1440 + a.debut ? m : a), null);
      s.premierMatch = premier ? { jour: premier.jour, heure: enHeure(premier.debut) } : null;
      if (s.attente.max > p.attenteMax) {
        alerte(`${s.nom} : un joueur pourrait attendre jusqu'à ${enDuree(s.attente.max)} entre deux matchs (objectif : ${enDuree(p.attenteMax)} au plus). Essayez « Proposer un échéancier » ou ajoutez des terrains.`, null);
      }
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

    const tous = series.flatMap((s) => s.ecarts || []);
    const attente = {
      moyenne: tous.length ? Math.round(tous.reduce((a, b) => a + b, 0) / tous.length) : 0,
      max: tous.length ? Math.round(Math.max(...tous)) : 0,
    };
    for (const s of series) delete s.ecarts;
    const horaires = erreurs.filter((e) => e.nature === "horaire").length;
    alertes.push({ texte: `Durées retenues : ${p.dureeSimple} min en simple, ${p.dureeDouble} min en double, plus ${p.marge} % de marge (${p.marge + p.margeFinales} % pour les demi-finales et finales). L'échéancier reste indicatif et doit être mis à jour pendant la compétition.`, ref: REF.programmation, info: true });
    return {
      faisable: horaires === 0,                                        // tous les matchs trouvent une place
      conforme: !erreurs.some((e) => e.nature === "rgc" || e.nature === "limite"),
      erreurs, alertes, series, jours, attente,
      matchs: matchs.filter((m) => m.place).map((m) => ({
        serie: m.serie, libelle: m.libelle, jour: m.jour, terrain: m.terrain, debut: enHeure(m.debut), fin: enHeure(m.finJour),
        debutMin: m.debut, finMin: m.finJour, phase: m.phase, rencontre: m.rencontre,
      })),
      totalMatchs: matchs.length, parametres: p,
    };
  }

  /* =====================================================================
     Propositions : répartition des séries sur les jours, échéancier optimisé
     ===================================================================== */

  const copie = (x) => JSON.parse(JSON.stringify(x));

  /** Note d'un échéancier (plus petit = meilleur). */
  function note(r, config, reference) {
    const rgc = r.erreurs.filter((e) => e.nature !== "horaire").length;
    const incomplets = r.series.filter((s) => s.format === "POED" && s.qualifies && (s.qualifies & (s.qualifies - 1))).length;
    const nonPlaces = r.series.reduce((t, s) => t + (s.nonPlaces || 0), 0);
    // Journées longues pénalisées (au carré) : journées équilibrées, fin plus tôt pour les joueurs.
    const fins = r.jours.reduce((t, j) => t + (j.finEstimee ? (enMinutes(j.finEstimee) - enMinutes(j.debut)) ** 2 / 120 : 0), 0);
    const depassement = r.series.reduce((t, s) => t + Math.max(0, (s.attente?.max || 0) - r.parametres.attenteMax), 0);
    const cumul = r.jours.reduce((t, j) => t + Math.max(0, j.cumulJoueur - 8), 0);
    let changements = 0;
    if (reference) {
      config.series.forEach((s, i) => {
        const a = reference.series[i];
        if (s.format !== a.format || (s.format === "POED" && (s.taillePoule !== a.taillePoule || s.sortants !== a.sortants))) changements++;
        if (s.format === "POED" && a.format === "POED" && s.sortants !== a.sortants) changements += 0.75;
      });
    }
    return nonPlaces * 1e6 + rgc * 1e5 + cumul * 500 + incomplets * 1500 + depassement * 60 +
      r.attente.max * 3 + r.attente.moyenne * 5 + fins + changements * 400;
  }

  /** Estimation rapide d'une série (sans programmation) : travail, chemin critique, matchs par joueur. */
  function estimer(s, i, p) {
    const matchs = [];
    const r = preparerSerie({ ...s, jourDebut: 0, jourFin: 0 }, i, { ...p, jours: [p.jours[0] || { debut: 0, fin: 0, terrains: 1 }] }, matchs);
    let chaine = 0;
    const niveau = new Array(matchs.length).fill(0);
    const suivants = matchs.map(() => []);
    for (const m of matchs) for (const d of m.deps) suivants[d].push(m.id);
    for (let k = matchs.length - 1; k >= 0; k--) {
      const m = matchs[k];
      const poule = m.phase === "poule" ? (m.tours - 1 - m.ordre) * (m.duree + p.repos) : 0;
      niveau[k] = m.duree + poule + (suivants[k].length ? p.repos + Math.max(...suivants[k].map((x) => niveau[x])) : 0);
      chaine = Math.max(chaine, niveau[k]);
    }
    return { travail: matchs.reduce((t, m) => t + m.duree, 0), chaine, maxJoueur: r.maxMatchsJoueur, type: r.type };
  }

  /** Propose un jour (ou deux jours consécutifs) pour chaque série : charge équilibrée, chaque série
   *  tient dans sa journée, disciplines d'un même joueur réparties pour rester sous 8 matchs par jour. */
  function repartirJours(config) {
    const p = parametres(config);
    const n = p.jours.length;
    const resultat = copie(config);
    if (!n || !config.series?.length) return { config: resultat, verification: verifier(resultat), notes: [] };
    const infos = config.series.map((s, i) => estimer(s, i, p));
    const plage = p.jours.map((j, d) => {
      const limite = d === n - 1 && !j.veilleFerie ? Math.min(j.fin, TYPES_COMPETITION[p.type].fin) : j.fin;
      return Math.max(1, limite - j.debut);
    });
    const capacite = p.jours.map((j, d) => Math.max(1, j.terrains) * plage[d]);
    const choix = [];
    for (let d = 0; d < n; d++) choix.push([d, d]);
    for (let d = 0; d < n - 1; d++) choix.push([d, d + 1]);

    const cout = (affectation) => {
      const charge = new Array(n).fill(0);
      const parType = p.jours.map(() => ({ simple: 0, double: 0, mixte: 0 }));
      let c = 0;
      affectation.forEach((option, i) => {
        if (!option) return;
        const [a, b] = option, info = infos[i], jours = b - a + 1;
        for (let d = a; d <= b; d++) {
          charge[d] += info.travail / jours / capacite[d];
          parType[d][info.type] = Math.max(parType[d][info.type], Math.ceil(info.maxJoueur / jours));
        }
        if (jours === 1 && info.chaine > 0.9 * plage[a]) c += 800;
        if (jours > 1) c += 60;
      });
      for (let d = 0; d < n; d++) {
        if (charge[d] > 0.8) c += 2000 * (charge[d] - 0.8);
        c += 100 * charge[d] * charge[d];
        const cumul = parType[d].simple + parType[d].double + parType[d].mixte;
        if (cumul > 8) c += 150 * (cumul - 8);
        c += 2 * cumul;
      }
      return c;
    };

    // Glouton (séries les plus lourdes d'abord), puis améliorations une série à la fois.
    const affectation = new Array(infos.length).fill(null);
    const ordre = infos.map((_, i) => i).sort((a, b) => infos[b].travail - infos[a].travail);
    for (const i of ordre) {
      let meilleur = null, meilleurCout = Infinity;
      for (const option of choix) {
        affectation[i] = option;
        const c = cout(affectation);
        if (c < meilleurCout - 1e-9) { meilleur = option; meilleurCout = c; }
      }
      affectation[i] = meilleur;
    }
    for (let passe = 0; passe < 30; passe++) {
      let ameliore = false;
      for (const i of ordre) {
        const actuel = affectation[i];
        let meilleurCout = cout(affectation), meilleur = actuel;
        for (const option of choix) {
          affectation[i] = option;
          const c = cout(affectation);
          if (c < meilleurCout - 1e-9) { meilleur = option; meilleurCout = c; }
        }
        affectation[i] = meilleur;
        if (meilleur !== actuel) ameliore = true;
      }
      if (!ameliore) break;
    }
    resultat.series.forEach((s, i) => { [s.jourDebut, s.jourFin] = affectation[i]; });

    // Autres points de départ : chaque discipline (simple, double, mixte) sur un jour, toutes combinaisons.
    let verification = verifier(resultat), score = note(verification, resultat);
    for (let code = 0; code < n ** 3; code++) {
      const jourDe = { simple: code % n, double: Math.floor(code / n) % n, mixte: Math.floor(code / n / n) % n };
      const essai = copie(resultat);
      essai.series.forEach((s, i) => { s.jourDebut = s.jourFin = jourDe[infos[i].type]; });
      const re = verifier(essai), sc = note(re, essai);
      if (sc < score - 1e-6) { resultat.series.forEach((s, i) => { s.jourDebut = essai.series[i].jourDebut; s.jourFin = essai.series[i].jourFin; }); verification = re; score = sc; }
    }

    // Affinage avec la programmation complète (heures de fin réelles, attente des joueurs).
    for (let passe = 0; passe < 3; passe++) {
      let ameliore = false;
      for (const i of ordre) {
        for (const [a, b] of choix) {
          const s = resultat.series[i];
          if (s.jourDebut === a && s.jourFin === b) continue;
          const essai = copie(resultat);
          [essai.series[i].jourDebut, essai.series[i].jourFin] = [a, b];
          const re = verifier(essai), sc = note(re, essai);
          if (sc < score - 1e-6) { resultat.series[i].jourDebut = a; resultat.series[i].jourFin = b; verification = re; score = sc; ameliore = true; }
        }
      }
      if (!ameliore) break;
    }
    // Une série qui ne tient toujours pas déborde sur le jour suivant.
    for (let essai = 0; essai < resultat.series.length && !verification.faisable; essai++) {
      const bloquee = verification.series.find((s, i) => s.nonPlaces && resultat.series[i].jourFin < n - 1);
      if (!bloquee) break;
      resultat.series[bloquee.index].jourFin++;
      verification = verifier(resultat);
    }
    return { config: resultat, verification };
  }

  /** Formats possibles (conformes au RGC) pour une série, le format saisi en premier. */
  function formatsPossibles(s) {
    const n = Math.floor(Number(s.inscrits) || 0);
    const r = [{ format: s.format, taillePoule: s.taillePoule, sortants: s.sortants }];
    if (n >= 6 && n <= 32 && (s.format === "POED" || s.format === "PO" && n > 7 || s.format === "ED" && n < 8)) {
      for (const sortants of [2, 1]) {
        for (const taille of [4, 3, 5, 6]) {
          const poules = repartirPoules(n, taille);
          if (poules && poules.length * sortants >= 2) r.push({ format: "POED", taillePoule: taille, sortants });
        }
      }
    }
    if (n >= 33 && s.format !== "ED") r.push({ format: "ED" });
    if (n >= 3 && n <= 7 && s.format !== "PO") r.push({ format: "PO" });
    return r;
  }

  /** Échéancier proposé par l'application : répartition des jours, formats (dans le respect du RGC
   *  et au plus près de la saisie) pour finir à l'heure avec le moins d'attente possible. */
  function proposer(config) {
    const reference = copie(config);
    let meilleur = repartirJours(config).config;
    let r = verifier(meilleur), score = note(r, meilleur, reference);
    const depart = verifier(reference);
    if (note(depart, reference, reference) < score) { meilleur = copie(reference); r = depart; score = note(depart, reference, reference); }
    for (let passe = 0; passe < 2; passe++) {
      let ameliore = false;
      meilleur.series.forEach((s, i) => {
        for (const f of formatsPossibles(reference.series[i])) {
          if (f.format === s.format && (f.format !== "POED" || (f.taillePoule === s.taillePoule && f.sortants === s.sortants))) continue;
          const essai = copie(meilleur);
          Object.assign(essai.series[i], f);
          const re = verifier(essai), sc = note(re, essai, reference);
          if (sc < score - 1e-6) { meilleur = essai; r = re; score = sc; ameliore = true; }
        }
      });
      const reparti = repartirJours(meilleur).config;
      const re = verifier(reparti), sc = note(re, reparti, reference);
      if (sc < score - 1e-6) { meilleur = reparti; r = re; score = sc; ameliore = true; }
      if (!ameliore) break;
    }
    return { config: meilleur, verification: r };
  }

  /** Différences entre deux configurations (pour afficher une proposition). */
  function differences(avant, apres) {
    const jours = (s) => (s.jourDebut === s.jourFin ? `jour ${s.jourDebut + 1}` : `jours ${s.jourDebut + 1}-${s.jourFin + 1}`);
    const format = (s) => (s.format === "POED" ? `poules de ${s.taillePoule}, ${s.sortants} sortant${s.sortants > 1 ? "s" : ""}` : FORMATS[s.format]);
    return apres.series.map((s, i) => {
      const a = avant.series[i] || s, changes = [];
      if (a.jourDebut !== s.jourDebut || a.jourFin !== s.jourFin) changes.push(`${jours(a)} → ${jours(s)}`);
      if (format(a) !== format(s)) changes.push(`${format(a)} → ${format(s)}`);
      return { nom: s.nom || `Série ${i + 1}`, changes };
    });
  }

  /** Message envoyé à l'IA : la compétition et sa vérification, sans données personnelles. */
  function messageIA(config) {
    const r = verifier(config);
    return JSON.stringify({
      competition: {
        type: TYPES_COMPETITION[r.parametres.type].nom, reposMinutes: r.parametres.repos, attenteMaxVisee: r.parametres.attenteMax,
        dureeSimple: r.parametres.dureeSimple, dureeDouble: r.parametres.dureeDouble,
        jours: config.jours.map((j, d) => ({ jour: d, debut: j.debut, fin: j.fin, terrains: j.terrains, veilleFerie: !!j.veilleFerie, limiteFin: r.jours[d]?.limite })),
      },
      series: config.series.map((s, i) => ({
        index: i, nom: s.nom, discipline: s.discipline, inscrits: s.inscrits, format: s.format, taillePoule: s.taillePoule,
        sortants: s.sortants, jourDebut: s.jourDebut, jourFin: s.jourFin,
      })),
      verification: {
        horairePasse: r.faisable, conformeRGC: r.conforme,
        jours: r.jours.map((j) => ({ jour: j.numero - 1, finEstimee: j.finEstimee, occupation: j.occupation, matchsMaxParJoueur: j.cumulJoueur })),
        series: r.series.map((s) => ({ index: s.index, resume: s.resume, matchs: s.nbMatchs, fin: s.fin, attenteMoyenne: s.attente?.moyenne, attenteMax: s.attente?.max, nonPlaces: s.nonPlaces })),
        erreurs: r.erreurs.map((e) => e.texte), alertes: r.alertes.filter((a) => !a.info).map((a) => a.texte),
      },
    });
  }

  /** Lit la réponse de l'IA et l'applique à une copie de la configuration (champs contrôlés). */
  function lirePropositionIA(config, texte) {
    const debut = texte.indexOf("{"), fin = texte.lastIndexOf("}");
    if (debut < 0 || fin <= debut) throw new Error("la réponse de l'IA ne contient pas de proposition (JSON) lisible");
    let donnees;
    try { donnees = JSON.parse(texte.slice(debut, fin + 1)); } catch (e) { throw new Error("la proposition de l'IA n'est pas un JSON valide"); }
    const resultat = copie(config), n = config.jours.length;
    for (const x of Array.isArray(donnees.series) ? donnees.series : []) {
      const s = resultat.series[Number(x.index)];
      if (!s) continue;
      if (FORMATS[x.format]) s.format = x.format;
      if ([3, 4, 5, 6].includes(Number(x.taillePoule))) s.taillePoule = Number(x.taillePoule);
      if ([1, 2].includes(Number(x.sortants))) s.sortants = Number(x.sortants);
      const a = Number(x.jourDebut), b = Number(x.jourFin ?? x.jourDebut);
      if (Number.isInteger(a) && a >= 0 && a < n) s.jourDebut = a;
      if (Number.isInteger(b) && b >= s.jourDebut && b < n) s.jourFin = b;
      if (s.jourFin < s.jourDebut) s.jourFin = s.jourDebut;
    }
    return { config: resultat, explication: String(donnees.explication || "").slice(0, 2000) };
  }

  global.Echeancier = { repartirJours, proposer, differences, messageIA, lirePropositionIA, note, verifier, enDuree, repartirPoules, toursPoule, DUREES_A07, DISCIPLINES, FORMATS, TYPES_COMPETITION, REF, enHeure, enMinutes };
})(typeof window !== "undefined" ? window : globalThis);
