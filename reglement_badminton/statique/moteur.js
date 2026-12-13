/* Moteur de questions-réponses pour la version en ligne (GitHub Pages).
 *
 * Portage en JavaScript de la partie « question » de reglement_badminton/moteur.py.
 * Le découpage en passages, les mots-clés de chaque passage et les poids BM25 sont
 * précalculés en Python (outils/construire_site.py) et chargés depuis index.json :
 * les résultats sont les mêmes que dans l'application.
 */
"use strict";

(function (global) {
  function creerMoteur(index) {
    const P = index.parametres;
    const motsVides = new Set(P.mots_vides);
    const table = P.synonymes;             // clé (mots au singulier) -> {racine ajoutée: poids}
    const formes = index.formes || {};     // racine -> mot lisible des textes
    const tailleExpressions = Math.max(1, ...Object.keys(table).map((c) => c.split(" ").length));
    const a = (objet, cle) => Object.prototype.hasOwnProperty.call(objet, cle);
    const suffixes = P.suffixes;
    const idf = index.idf;
    const vocabulaire = Object.keys(idf).filter((t) => t.length >= 4 && !/^\d+$/.test(t)).sort();
    const passages = index.passages;
    const docs = index.documents;

    // Index inversé : terme -> indices des passages.
    const inverse = new Map();
    passages.forEach((p, i) => {
      for (const t of Object.keys(p.j)) {
        if (!inverse.has(t)) inverse.set(t, []);
        inverse.get(t).push(i);
      }
    });

    const sansAccents = (s) => s.normalize("NFD").replace(/\p{Mn}/gu, "");
    const mots = (texte) =>
      sansAccents(texte.toLowerCase()).replace(/'/g, " ").replace(/-/g, "").match(/[a-z0-9]+/g) || [];

    function raciner(mot) {
      if (mot.length > 3 && "sx".includes(mot.at(-1)) && !"su".includes(mot.at(-2))) mot = mot.slice(0, -1);
      for (const s of suffixes) {
        if (mot.endsWith(s) && mot.length - s.length >= 4) return mot.slice(0, -s.length);
      }
      return mot;
    }

    const utile = (mot) => !motsVides.has(mot) && (mot.length >= 2 || /^\d+$/.test(mot));
    const jetons = (texte) => mots(texte).filter(utile).map(raciner);
    const singulier = (mot) =>
      (mot.length > 3 && mot.at(-1) === "x") || (mot.length > 3 && mot.at(-1) === "s" && mot.at(-2) !== "s") ? mot.slice(0, -1) : mot;

    /** Distance d'édition bornée (même calcul que moteur.py). */
    function distance(x, y, limite) {
      if (Math.abs(x.length - y.length) > limite) return limite + 1;
      let avant = null, ligne = Array.from({ length: y.length + 1 }, (_, j) => j);
      for (let i = 1; i <= x.length; i++) {
        const nouvelle = [i];
        for (let j = 1; j <= y.length; j++) {
          const cout = x[i - 1] === y[j - 1] ? 0 : 1;
          nouvelle[j] = Math.min(ligne[j] + 1, nouvelle[j - 1] + 1, ligne[j - 1] + cout);
          if (avant !== null && i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) {
            nouvelle[j] = Math.min(nouvelle[j], avant[j - 2] + 1);
          }
        }
        if (Math.min(...nouvelle) > limite) return limite + 1;
        avant = ligne;
        ligne = nouvelle;
      }
      return Math.min(ligne.at(-1), limite + 1);
    }

    function corriger(racine) {
      const limite = racine.length < 8 ? 1 : 2;
      let meilleurs = [], record = limite + 1;
      for (const t of vocabulaire) {
        if (t[0] !== racine[0] || Math.abs(t.length - racine.length) > limite) continue;
        const d = distance(racine, t, limite);
        if (d < record) { meilleurs = [t]; record = d; } else if (d === record) meilleurs.push(t);
      }
      if (record > limite) return [];
      return meilleurs.sort((x, y) => idf[x] - idf[y] || (x < y ? -1 : x > y ? 1 : 0)).slice(0, 2);
    }

    function analyser(question) {
      const liste = mots(question);
      const racines = liste.map(raciner), cles = liste.map(singulier), gardes = liste.map(utile);
      const couverts = liste.map(() => false);
      const termes = new Map(), concepts = [], corrections = [];
      const fixer = (t, poids) => termes.set(t, Math.max(termes.get(t) || 0, poids));
      for (let taille = tailleExpressions; taille > 1; taille--) {
        for (let i = 0; i + taille <= liste.length; i++) {
          const cle = cles.slice(i, i + taille).join(" ");
          if (!a(table, cle)) continue;
          const propres = new Set();
          for (let j = i; j < i + taille; j++) { if (gardes[j]) propres.add(racines[j]); couverts[j] = true; }
          const ajouts = Object.entries(table[cle]);
          concepts.push([propres, new Set(ajouts.filter(([, w]) => w >= 1).map(([t]) => t))]);
          for (const [t, w] of ajouts) fixer(t, w);
        }
      }
      const compte = new Map();
      racines.forEach((r, j) => { if (gardes[j] && !couverts[j]) compte.set(r, (compte.get(r) || 0) + 1); });
      racines.forEach((r, j) => {
        if (!gardes[j]) return;
        const c = couverts[j], k = cles[j];
        fixer(r, c ? 1.0 : 2.0 + 0.5 * (compte.get(r) - 1));
        const ajouts = a(table, k) ? Object.entries(table[k]) : [];
        for (const [t, w] of ajouts) fixer(t, w);
        const alternatives = ajouts.filter(([, w]) => w >= 1).map(([t]) => t);
        if (!c && !a(idf, r) && !a(table, k) && r.length >= 5 && !/^\d+$/.test(r)) {
          const proches = corriger(r);
          if (proches.length) corrections.push([r, proches]);
          for (const t of proches) fixer(t, 1.5);
          alternatives.push(...proches);
        }
        if (!c) concepts.push([new Set([r]), new Set(alternatives)]);
      });
      return { termes, concepts, corrections };
    }

    function confiance(i, brut, analyse) {
      const total_ = analyse.concepts.length;
      if (!total_) return { pourcentage: 0, niveau: "faible", trouves: 0, total: 0 };
      const j = passages[i].j;
      const valeurs = Object.values(idf);
      const idfMoyen = valeurs.reduce((x, y) => x + y, 0) / Math.max(valeurs.length, 1);
      let total = 0, obtenu = 0, ideal = 0, trouves = 0;
      for (const [propres, alternatives] of analyse.concepts) {
        const tous = [...new Set([...propres, ...alternatives])].filter((t) => a(idf, t));
        const poids = tous.length ? Math.max(...tous.map((t) => idf[t])) : idfMoyen;
        total += poids;
        if ([...propres].some((t) => a(j, t))) { obtenu += poids; trouves++; }
        else if ([...alternatives].some((t) => a(j, t))) { obtenu += 0.85 * poids; trouves++; }
        ideal += tous.length ? Math.max(...tous.map((t) => (analyse.termes.get(t) || 0) * idf[t])) : 0;
      }
      const force = ideal ? Math.min(1, brut / ideal) : 0;
      const pourcentage = Math.floor(95 * (obtenu / total) * (0.55 + 0.45 * force) + 0.5);
      const niveau = pourcentage >= 70 ? "élevée" : pourcentage >= 40 ? "moyenne" : "faible";
      return { pourcentage, niveau, trouves, total: total_ };
    }

    const echapperRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const RE_PHRASE = /(?<=[.;:!?])\s+|\n(?=\d+(?:\.\d+)*\.?\s)|\n(?=[•\-–] )/;

    function phrasesCles(indices, termes, maximum = 3) {
      const candidates = [];
      indices.forEach((i, rang) => {
        const p = passages[i];
        for (let phrase of p.x.split(RE_PHRASE)) {
          phrase = phrase.split(/\s+/).filter(Boolean).join(" ");
          if (phrase.length < 30 || phrase.length > 600) continue;
          const presents = [...new Set(jetons(phrase))].filter((t) => termes.has(t));
          if (!presents.length) continue;
          let score = presents.reduce((s, t) => s + termes.get(t) * (idf[t] || 0), 0) / (1 + 0.15 * rang);
          score /= Math.log(phrase.length + 20) / 4;
          candidates.push([score, phrase, p]);
        }
      });
      candidates.sort((a, b) => b[0] - a[0]);
      const choisies = [], vues = new Set();
      for (const [, phrase, p] of candidates) {
        if (vues.has(phrase)) continue;
        vues.add(phrase);
        const d = docs[p.d];
        choisies.push({ texte: phrase, doc_id: d.id, doc_titre: d.titre, page: p.p, article: p.t.length ? p.t.at(-1) : "" });
        if (choisies.length === maximum) break;
      }
      return choisies;
    }

    function interroger(question, nombre = 6, documents = null) {
      const filtre = documents && documents.length ? new Set(documents) : null;
      const analyse = analyser(question);
      const termes = analyse.termes;
      const numeros = question.match(/\b\d+(?:\.\d+)+\b/g) || [];

      const bruts = new Map();
      for (const [terme, poids] of termes) {
        const v = idf[terme];
        if (v === undefined) continue;
        for (const i of inverse.get(terme) || []) {
          const p = passages[i];
          if (filtre && !filtre.has(docs[p.d].id)) continue;
          const tf = p.j[terme];
          const norme = tf + P.k1 * (1 - P.b + P.b * p.l / index.longueur_moyenne);
          bruts.set(i, (bruts.get(i) || 0) + poids * v * tf * (P.k1 + 1) / norme);
        }
      }
      const scores = new Map();
      const nbConcepts = Math.max(analyse.concepts.length, 1);
      for (const [i, s] of bruts) {
        const p = passages[i];
        const trouves = analyse.concepts.filter(([pr, au]) => [...pr, ...au].some((t) => a(p.j, t))).length;
        let bonus = 1 + 0.6 * trouves / nbConcepts;
        if (numeros.some((n) => new RegExp("(^|\\s)" + echapperRegex(n) + "\\.?\\s").test(p.x))) bonus *= 1.8;
        scores.set(i, s * bonus);
      }
      const meilleurs = [...scores.keys()].sort((x, y) => scores.get(y) - scores.get(x)).slice(0, nombre);
      if (!meilleurs.length) {
        return { question, reponse_courte: [], passages: [], termes: [], elargissement: [], corrections: [],
                 confiance: { pourcentage: 0, niveau: "faible", trouves: 0, total: analyse.concepts.length } };
      }
      const maximum = scores.get(meilleurs[0]);
      const originaux = new Set(analyse.concepts.flatMap(([pr]) => [...pr]));
      const presents = new Set(meilleurs.flatMap((i) => Object.keys(passages[i].j)));
      const forme = (t) => (a(formes, t) ? formes[t] : t);
      const elargissement = [...new Set([...termes].filter(([t, w]) => w >= 1 && !originaux.has(t) && presents.has(t)).map(([t]) => forme(t)))].sort();
      const termesAffiches = [...new Set([
        ...mots(question).filter((m) => utile(m) && m.length > 2),
        ...elargissement.flatMap((e) => e.split("-")).filter((x) => x.length > 2),
      ])].sort();
      return {
        question,
        reponse_courte: phrasesCles(meilleurs.slice(0, 3), termes),
        passages: meilleurs.map((i) => {
          const p = passages[i], d = docs[p.d];
          return {
            doc_id: d.id, doc_titre: d.titre, categorie: d.categorie, page: p.p, titres: p.t, texte: p.x,
            pertinence: Math.round(100 * scores.get(i) / maximum),
          };
        }),
        termes: termesAffiches,
        elargissement,
        corrections: analyse.corrections.map(([m, proches]) => [m, proches.map(forme)]),
        confiance: confiance(meilleurs[0], bruts.get(meilleurs[0]), analyse),
      };
    }

    return { interroger, jetons };
  }

  global.creerMoteur = creerMoteur;
})(typeof window !== "undefined" ? window : globalThis);
