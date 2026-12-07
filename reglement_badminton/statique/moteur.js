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
    const synonymes = P.synonymes;
    const suffixes = P.suffixes;
    const idf = index.idf;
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

    function jetons(texte, etendre = false) {
      const r = [];
      for (const mot of mots(texte)) {
        if (motsVides.has(mot) || (mot.length < 2 && !/^\d+$/.test(mot))) continue;
        r.push(raciner(mot));
        if (etendre && Object.prototype.hasOwnProperty.call(synonymes, mot)) {
          for (const m of mots(synonymes[mot])) if (!motsVides.has(m)) r.push(raciner(m));
        }
      }
      return r;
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
      const originaux = jetons(question);
      const termes = new Map(jetons(question, true).map((t) => [t, 1.0]));
      for (const t of originaux) termes.set(t, 1.0 + 0.5 * (originaux.filter((x) => x === t).length - 1) + 1.0);
      const numeros = question.match(/\b\d+(?:\.\d+)+\b/g) || [];

      const scores = new Map();
      for (const [terme, poids] of termes) {
        const v = idf[terme];
        if (v === undefined) continue;
        for (const i of inverse.get(terme) || []) {
          const p = passages[i];
          if (filtre && !filtre.has(docs[p.d].id)) continue;
          const tf = p.j[terme];
          const norme = tf + P.k1 * (1 - P.b + P.b * p.l / index.longueur_moyenne);
          scores.set(i, (scores.get(i) || 0) + poids * v * tf * (P.k1 + 1) / norme);
        }
      }
      const distincts = new Set(originaux);
      for (const [i, s] of scores) {
        const p = passages[i];
        const couverture = [...distincts].filter((t) => t in p.j).length / Math.max(distincts.size, 1);
        let bonus = 1 + 0.6 * couverture;
        if (numeros.some((n) => new RegExp("(^|\\s)" + echapperRegex(n) + "\\.?\\s").test(p.x))) bonus *= 1.8;
        scores.set(i, s * bonus);
      }
      const meilleurs = [...scores.keys()].sort((a, b) => scores.get(b) - scores.get(a)).slice(0, nombre);
      const termesAffiches = [...new Set(mots(question).filter((m) => !motsVides.has(m) && m.length > 2))].sort();
      if (!meilleurs.length) return { question, reponse_courte: [], passages: [], termes: [] };
      const maximum = scores.get(meilleurs[0]);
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
      };
    }

    return { interroger, jetons };
  }

  global.creerMoteur = creerMoteur;
})(typeof window !== "undefined" ? window : globalThis);
