/* IA dans le navigateur — version en ligne (GitHub Pages), sans serveur.
 *
 * Équivalent JavaScript de reglement_badminton/ia.py : mêmes fournisseurs et mêmes
 * consignes (ia_config.json). L'appel part directement du navigateur vers le
 * fournisseur choisi (Gemini, OpenAI, Mistral, Ollama…). Les réglages, clés d'API
 * comprises, sont conservés uniquement dans ce navigateur (localStorage).
 */
"use strict";

(function (global) {
  const CLE_STOCKAGE = "reglement-badminton-ia";

  function creerIA(config, moteur) {
    const fournisseurs = Object.fromEntries(config.fournisseurs.map((f) => [f.id, f]));
    const urlParDefaut = fournisseurs.local.url;
    let cacheModeles = {};

    function lire() {
      let r = {};
      try { r = JSON.parse(localStorage.getItem(CLE_STOCKAGE) || "{}"); } catch (e) { r = {}; }
      const reglages = {};
      for (const id of Object.keys(fournisseurs)) reglages[id] = { url: "", cle: "", modele: "", ...(r.fournisseurs || {})[id] };
      return { actif: fournisseurs[r.actif] ? r.actif : "local", fournisseurs: reglages, viaRelais: r.viaRelais !== false };
    }
    let etatStocke = lire();
    const ecrire = () => localStorage.setItem(CLE_STOCKAGE, JSON.stringify(etatStocke));

    function normaliserUrl(url, defaut = urlParDefaut) {
      url = (url || "").trim().replace(/\/+$/, "");
      if (!url) return defaut;
      if (!url.includes("://")) url = "http://" + url;
      let u;
      try { u = new URL(url); } catch (e) { throw new Error(`adresse invalide : ${url}`); }
      if (!["http:", "https:"].includes(u.protocol) || !u.hostname) throw new Error(`adresse invalide : ${url}`);
      if (u.pathname === "/" || u.pathname === "") url += "/v1";
      return url;
    }

    // Relais en ligne (config.js) : le navigateur ne contacte que lui, il appelle le fournisseur.
    const RELAIS = String((global.CONFIG_APP && global.CONFIG_APP.relais) || "").replace(/\/+$/, "");
    const RELAYABLES = ["gemini", "openai", "mistral"];
    let etatRelais = { cleServeur: [] };
    let promesseRelais = null;
    const chargerRelais = () => {
      if (!RELAIS) return Promise.resolve(etatRelais);
      if (!promesseRelais) {
        promesseRelais = fetch(`${RELAIS}/etat`, { cache: "no-store" }).then((r) => r.json())
          .then((e) => { etatRelais = { cleServeur: e.cleServeur || [] }; return etatRelais; })
          .catch(() => etatRelais);
      }
      return promesseRelais;
    };
    const parRelais = (id = etatStocke.actif) => !!RELAIS && etatStocke.viaRelais && RELAYABLES.includes(id);
    const cleRequise = (id = etatStocke.actif) => fournisseurs[id].cle_requise && !(parRelais(id) && etatRelais.cleServeur.includes(id));
    const actif = () => fournisseurs[etatStocke.actif];
    const reglagesActifs = () => etatStocke.fournisseurs[etatStocke.actif];
    const urlActive = () => (parRelais() ? `${RELAIS}/ia/${etatStocke.actif}`
      : actif().url_modifiable ? normaliserUrl(reglagesActifs().url, actif().url || urlParDefaut) : actif().url);

    function filtrerModeles(ids) {
      const propres = [...new Set(ids.map((i) => i.replace(/^models\//, "")))];
      return propres.filter((m) => !config.modeles_exclus.some((e) => m.toLowerCase().includes(e))).sort();
    }

    function modelePrefere(id, disponibles) {
      for (const p of fournisseurs[id].preferes || []) {
        if (disponibles.includes(p)) return p;
        const m = disponibles.find((x) => x.includes(p) && !x.includes("lite") && !x.includes("preview"));
        if (m) return m;
      }
      return disponibles[0] || "";
    }

    /** Le navigateur n'indique pas pourquoi un appel échoue : on fait un second appel, minimal, pour distinguer
     *  un réseau qui bloque le fournisseur (proxy d'entreprise, pare-feu, bloqueur) d'une requête refusée. */
    async function diagnostiquer(url, f, erreur) {
      const hote = new URL(url).hostname;
      const relais = parRelais();
      if (typeof navigator !== "undefined" && navigator.onLine === false) return "pas de connexion Internet (appareil hors ligne).";
      let joignable = false;
      try {
        const abandon = new AbortController();
        const minuteur = setTimeout(() => abandon.abort(), 6000);
        await fetch(url + "/models", { mode: "no-cors", cache: "no-store", signal: abandon.signal });
        clearTimeout(minuteur);
        joignable = true;
      } catch (e) { /* réseau bloqué ou serveur injoignable */ }
      if (f.id === "local" || f.id === "autre") {
        const ollama = f.id === "local" ? ` Pour Ollama, autorisez ce site : OLLAMA_ORIGINS=${location.origin} (puis redémarrez Ollama).` : "";
        return joignable
          ? `le serveur ${hote} répond mais refuse les appels depuis ce site (CORS).${ollama}`
          : `connexion impossible à ${url} : serveur arrêté ou adresse incorrecte.${ollama}`;
      }
      if (joignable) {
        return `${hote} est joignable mais la requête a été refusée par le navigateur (${erreur.message || erreur.name}). ` +
          "Recollez la clé d'API (sans espace ni retour à la ligne) ; si le problème persiste, désactivez les extensions " +
          "(bloqueur de publicité, antivirus web) pour ce site.";
      }
      if (relais) {
        return `le relais en ligne (${hote}) est injoignable depuis ce réseau. Votre réseau (proxy ou pare-feu d'entreprise) ` +
          "le bloque peut-être : demandez au service informatique d'autoriser ce domaine, ou essayez un autre réseau.";
      }
      return `votre réseau bloque l'accès à ${hote} (${f.nom}). C'est le cas de nombreux réseaux d'entreprise ` +
        "(proxy ou pare-feu qui filtre les services d'IA), de certains bloqueurs ou VPN. Pour vérifier : ouvrez " +
        `https://${hote}/v1beta/openai/models dans un onglet — un message « Please pass a valid API key » signifie que le ` +
        "réseau passe, une page d'erreur ou de blocage qu'il est filtré. Solutions : un autre réseau (partage de connexion " +
        "du téléphone), demander l'ouverture de ce domaine au service informatique, ou une IA locale (Ollama).";
    }

    /** Message lisible à partir d'une erreur HTTP (format d'erreur de Google, d'OpenAI…). */
    function messageErreur(statut, texte, adresse, f) {
      let detail = texte.slice(0, 300);
      try {
        let d = JSON.parse(texte);
        if (Array.isArray(d)) d = d[0];
        detail = (d.error && (d.error.message || d.error)) || d.message || detail;
      } catch (e) { /* texte brut */ }
      const cleRefusee = [400, 401, 403].includes(statut) && /key|clé|auth|token|unauthori|permission|credential/i.test(String(detail));
      if (cleRefusee) return `${f.nom} a refusé la clé d'API (HTTP ${statut} : ${detail}). ${f.conseil_cle_refusee || ""}`.trim();
      return `HTTP ${statut} sur ${adresse} : ${detail}`;
    }

    async function requete(chemin, corps = null, delai = 8000) {
      const f = actif(), r = reglagesActifs(), url = urlActive();
      await chargerRelais();
      if (cleRequise() && !r.cle) throw new Error(`clé d'API ${f.nom} manquante (bouton « Réglages IA »)`);
      const entetes = { "Content-Type": "application/json" };
      if (r.cle) entetes.Authorization = `Bearer ${r.cle}`;
      const abandon = new AbortController();
      const minuteur = setTimeout(() => abandon.abort(), delai);
      let reponse;
      try {
        reponse = await fetch(url + chemin, {
          method: corps ? "POST" : "GET", headers: entetes, signal: abandon.signal,
          body: corps ? JSON.stringify(corps) : undefined,
        });
      } catch (e) {
        if (e.name === "AbortError") throw new Error(`pas de réponse de ${url} (délai dépassé)`);
        throw new Error(await diagnostiquer(url, f, e));
      } finally {
        clearTimeout(minuteur);
      }
      const texte = await reponse.text();
      if (!reponse.ok) {
        const erreur = new Error(messageErreur(reponse.status, texte, url + chemin, f));
        erreur.code = reponse.status;
        throw erreur;
      }
      return JSON.parse(texte);
    }

    async function tester() {
      const liste = filtrerModeles(((await requete("/models")).data || []).map((m) => m.id));
      cacheModeles[etatStocke.actif] = liste;
      return liste;
    }

    async function modeleEffectif() {
      if (reglagesActifs().modele) return reglagesActifs().modele;
      const choix = modelePrefere(etatStocke.actif, cacheModeles[etatStocke.actif] || (await tester()));
      if (!choix) throw new Error("aucun modèle disponible sur le serveur");
      return choix;
    }

    async function discuter(consigne, message, delai = 300000) {
      const corps = {
        model: await modeleEffectif(), temperature: 0.1, stream: false,
        messages: [{ role: "system", content: consigne }, { role: "user", content: message }],
      };
      const parametres = actif().parametres || {};
      let r;
      try {
        r = await requete("/chat/completions", { ...corps, ...parametres }, delai);
      } catch (e) {
        if (!Object.keys(parametres).length || e.code !== 400) throw e;
        r = await requete("/chat/completions", corps, delai); // modèle sans ces options
      }
      return ((r.choices[0].message || {}).content || "").trim();
    }

    function formaterExtraits(question, passages) {
      const extraits = passages.map((p, i) => {
        const article = p.titres.length ? ` — ${p.titres.at(-1)}` : "";
        return `[${i + 1}] ${p.doc_titre}${article} (page ${p.page})\n${p.texte}`;
      });
      return "Extraits du règlement :\n\n" + extraits.join("\n\n") + `\n\nQuestion du juge-arbitre : ${question}`;
    }

    function nettoyerMotsCles(texte) {
      const ligne = texte.trim().split("\n").find((l) => l.trim()) || "";
      return ligne.replace(/[^\p{L}\p{N}_\s'-]/gu, " ").split(/\s+/).filter(Boolean).join(" ").slice(0, 200);
    }

    function publique() {
      return {
        actif: etatStocke.actif, nom: actif().nom, url: urlActive(), cle_definie: !!reglagesActifs().cle,
        modele: reglagesActifs().modele, stockage: "ce navigateur",
        relais: { disponible: !!RELAIS, actif: parRelais(), viaRelais: etatStocke.viaRelais, relayables: RELAYABLES, cleServeur: etatRelais.cleServeur },
        fournisseurs: config.fournisseurs.map((f) => {
          const r = etatStocke.fournisseurs[f.id];
          return {
            id: f.id, nom: f.nom, url: f.url_modifiable ? (r.url || f.url) : f.url, url_modifiable: f.url_modifiable,
            cle_requise: cleRequise(f.id), cle_definie: !!r.cle, modele: r.modele, lien_cle: f.lien_cle || "",
            par_relais: parRelais(f.id), cle_relais: parRelais(f.id) && etatRelais.cleServeur.includes(f.id),
            aide: f.aide || "", confidentialite: f.confidentialite || "",
          };
        }),
      };
    }

    return {
      /** Réglages publics (sans les clés) + modèles disponibles. */
      async etat(avecTest = false) {
        await chargerRelais();
        const e = publique();
        e.modeles = cacheModeles[etatStocke.actif] || [];
        if (avecTest) {
          try { e.modeles = await tester(); } catch (err) { e.erreur = err.message; }
        }
        e.modele_suggere = e.modele || modelePrefere(etatStocke.actif, e.modeles);
        return e;
      },
      /** Enregistre les réglages (dans ce navigateur) puis teste la connexion si demandé. */
      async modifier({ fournisseur, url, cle, modele, viaRelais, tester: avecTest = true }) {
        if (viaRelais !== undefined) etatStocke.viaRelais = !!viaRelais;
        if (fournisseur !== undefined) {
          if (!fournisseurs[fournisseur]) throw new Error(`fournisseur inconnu : ${fournisseur}`);
          etatStocke.actif = fournisseur;
        }
        const r = reglagesActifs();
        if (url !== undefined && actif().url_modifiable) r.url = normaliserUrl(url, actif().url || urlParDefaut);
        if (cle !== undefined) {
          // Espaces, retours à la ligne et caractères invisibles collés avec la clé : retirés.
          r.cle = cle.replace(/[\s\u200B-\u200F\u2060\uFEFF]/g, "");
          if (/[^\x21-\x7E]/.test(r.cle)) throw new Error("la clé d'API contient des caractères inattendus : recopiez-la depuis le site du fournisseur");
        }
        if (modele !== undefined) r.modele = modele.trim();
        delete cacheModeles[etatStocke.actif];
        ecrire();
        return this.etat(avecTest);
      },
      /** Recherche assistée (facultative) puis réponse rédigée à partir des extraits. */
      async repondre(question, docs, rechercheIA) {
        let motsCles = "", avertissement = "";
        if (rechercheIA) {
          try {
            motsCles = nettoyerMotsCles(await discuter(config.consigne_recherche, question, 60000));
          } catch (e) {
            avertissement = `Recherche assistée indisponible : ${e.message}`;
          }
        }
        const resultat = moteur.interroger(`${question} ${motsCles}`.trim(), 8, docs);
        const reponse = await discuter(config.consigne_reponse, formaterExtraits(question, resultat.passages));
        return { reponse, passages: resultat.passages, mots_cles: motsCles, avertissement,
                 modele: await modeleEffectif(), fournisseur: actif().nom };
      },
      /** Proposition d'échéancier (réponse JSON de l'IA, vérifiée ensuite par l'application). */
      async proposerEcheancier(message) {
        const reponse = await discuter(config.consigne_echeancier, message, 180000);
        return { reponse, modele: await modeleEffectif(), fournisseur: actif().nom };
      },
      /** Efface toutes les clés et réglages enregistrés dans ce navigateur. */
      oublier() {
        localStorage.removeItem(CLE_STOCKAGE);
        etatStocke = lire();
        cacheModeles = {};
      },
    };
  }

  global.creerIA = creerIA;
})(typeof window !== "undefined" ? window : globalThis);
