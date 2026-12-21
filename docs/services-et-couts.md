# Services utilisés et coûts

Aucun service payant n'a été souscrit.

| Service | Usage | Coût pour ce prototype |
|---|---|---|
| Vercel (plan Hobby) | hébergement Next.js, cron quotidien | 0 € ; le plan Hobby est limité à un usage non commercial : un usage par des équipes en entreprise relève du plan Pro (≈ 20 $ par membre et par mois au moment de l'écriture, à vérifier) |
| GitHub | dépôt privé, actions (CI, encodage hebdomadaire) | 0 € dans les quotas gratuits d'Actions |
| Google Sheets API / Google Cloud | lecture et écriture du classeur par compte de service | 0 € (quota gratuit : 300 requêtes/min/projet ; l'application en fait une par chargement de catalogue) |
| Hugging Face (hub) | téléchargement public du modèle par les navigateurs | 0 €, sans compte ; remplaçable par un hébergement interne |
| Fournisseur d'embeddings / LLM | aucun | 0 € |

Coûts variables à surveiller : bande passante Vercel (index de recherche ≈ 1 à 3 Mo compressés pour 1 000 fiches,
WASM ONNX ≈ 14 à 27 Mo par nouvel utilisateur, mis en cache un an).
