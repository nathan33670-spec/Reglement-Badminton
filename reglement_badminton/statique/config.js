/* Réglages de l'application (remplacés à la construction par GitHub Actions si besoin).
 * relais : adresse du relais en ligne (Cloudflare Worker, dossier relais/), qui
 *   - crée les tickets GitHub anonymes (« Suggérer une amélioration ») ;
 *   - relaie les appels à l'IA (Gemini, OpenAI, Mistral) : le navigateur ne contacte que le relais,
 *     ce qui contourne un proxy d'entreprise qui bloque les services d'IA.
 * Vide : ticket GitHub prérempli et appels à l'IA directs depuis le navigateur. */
window.CONFIG_APP = {
  depot: "nathan33670-spec/Reglement-Badminton",
  relais: "",
};
