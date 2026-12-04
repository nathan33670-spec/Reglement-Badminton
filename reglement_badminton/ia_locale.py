"""Réponse rédigée par un modèle de langage LOCAL (optionnel).

Si Ollama (https://ollama.com) est installé et lancé sur cet ordinateur,
l'application peut lui demander de rédiger une réponse à partir des extraits
du règlement trouvés par le moteur de recherche. Tout reste en local
(127.0.0.1). Sans Ollama, l'application fonctionne normalement.
"""

from __future__ import annotations

import json
import urllib.request

URL_OLLAMA = "http://127.0.0.1:11434"

CONSIGNE = (
    "Tu es un assistant expert du règlement des compétitions de badminton de la "
    "Fédération Française de Badminton (FFBaD). Réponds en français, de façon concise et précise, "
    "UNIQUEMENT à partir des extraits fournis. Cite tes sources entre crochets avec leur numéro, "
    "par exemple [2]. Si les extraits ne permettent pas de répondre, dis-le clairement et "
    "n'invente rien."
)


def modeles_disponibles() -> list[str]:
    try:
        with urllib.request.urlopen(URL_OLLAMA + "/api/tags", timeout=1.5) as reponse:
            return [m["name"] for m in json.load(reponse).get("models", [])]
    except Exception:
        return []


def rediger_reponse(question: str, passages: list[dict], modele: str) -> str:
    extraits = []
    for i, p in enumerate(passages, 1):
        article = f" — {p['titres'][-1]}" if p["titres"] else ""
        extraits.append(f"[{i}] {p['doc_titre']}{article} (page {p['page']})\n{p['texte']}")
    message = "Extraits du règlement :\n\n" + "\n\n".join(extraits) + f"\n\nQuestion : {question}"
    corps = json.dumps(
        {
            "model": modele,
            "stream": False,
            "options": {"temperature": 0.1},
            "messages": [{"role": "system", "content": CONSIGNE}, {"role": "user", "content": message}],
        }
    ).encode()
    requete = urllib.request.Request(URL_OLLAMA + "/api/chat", data=corps, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(requete, timeout=600) as reponse:
        return json.load(reponse)["message"]["content"].strip()
