/* Service worker de la version en ligne : l'application reste utilisable hors ligne
 * (gymnase sans réseau). Version __VERSION__ — fichier généré par outils/construire_site.py.
 *  - l'interface et les textes sont mis en cache à l'installation ;
 *  - les PDF sont mis en cache à la première consultation ;
 *  - les appels aux fournisseurs d'IA (autres domaines) ne sont jamais interceptés. */
"use strict";

const CACHE = "juge-arbitre-__VERSION__";
const FICHIERS = __FICHIERS__;

self.addEventListener("install", (ev) => {
  ev.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil(caches.keys()
    .then((noms) => Promise.all(noms.filter((n) => n.startsWith("juge-arbitre-") && n !== CACHE).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (ev) => {
  const url = new URL(ev.request.url);
  if (ev.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.includes("/pdf/")) {
    // PDF : réseau d'abord (fichier à jour), copie en cache pour le hors-ligne.
    ev.respondWith(fetch(ev.request).then((r) => {
      if (r.ok) { const copie = r.clone(); caches.open(CACHE).then((c) => c.put(ev.request, copie)); }
      return r;
    }).catch(() => caches.match(ev.request, { ignoreSearch: true })));
    return;
  }
  // Interface et textes : cache d'abord (nouvelle version = nouveau cache), sinon réseau.
  ev.respondWith(caches.match(ev.request, { ignoreSearch: true }).then((r) => r || fetch(ev.request)));
});
