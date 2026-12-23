# Synchronisation et index

## Lecture du catalogue

Le serveur lit le Google Sheets (un appel `batchGet` pour tous les onglets), valide chaque ligne avec Zod et
construit le catalogue. Le résultat est gardé en mémoire 5 minutes par instance (`CATALOG_TTL_SECONDS`) et les
pages sont régénérées en ISR toutes les 5 minutes au plus.

Chaque instance serverless garde sa propre copie. Pour qu'une synchronisation soit vue partout sans attendre ces
5 minutes, un tampon de génération de quelques octets est partagé dans le cache de données Next (tag
`catalog-generation`). `/api/sync` l'invalide ; une instance dont la copie porte un autre tampon relit le classeur
à sa requête suivante. Le catalogue lui-même n'est pas mis dans ce cache, limité à 2 Mo par entrée.

Si Google Sheets est indisponible, l'instance continue de servir le dernier catalogue chargé.

## Déclencheurs

| Déclencheur | Fréquence | Authentification |
|---|---|---|
| Vercel Cron → `GET /api/sync` | quotidien, 6 h UTC (`vercel.json`) | `CRON_SECRET` (envoyé par Vercel) |
| Manuel → `POST /api/sync` | à la demande | `Authorization: Bearer $SYNC_SECRET` |
| Script Gmail → `POST /api/sync` | si le site diffère du classeur (contrôle horaire) | `SYNC_SECRET` |
| Action GitHub *Index sémantique* | lundi 13 h UTC, ou manuel | secrets GitHub |

`/api/sync` relit le classeur, valide, compare avec la version précédente (lignes modifiées), adopte la nouvelle
version et régénère les pages. Garde-fou : si le nombre de fiches publiées chute de plus de moitié (onglet vidé,
mauvais classeur), la synchronisation est refusée (HTTP 409) et la version précédente reste en ligne.

Réponse type :

```json
{ "status": "ok", "source": "google_sheets", "published": 28, "changed_rows": 2, "rejected_rows": 0,
  "embeddings": { "up_to_date": 27, "to_encode": 1 } }
```

La date de dernière synchronisation est affichée en pied de page et dans `/admin`.

## Index sémantique incrémental

Chaque fiche a un texte canonique (problématique, fonction, processus, solution, secteur, technologies,
bénéfices, données, questions, tags ; `src/lib/canonical.ts`) et un hash de ce texte.

- `npm run embed` n'encode que les fiches dont le hash a changé et écrit les vecteurs dans l'onglet `_embeddings`.
  Une modification de fiche n'entraîne donc jamais de recalcul complet.
- Le navigateur charge les vecteurs à jour. Pour une fiche sans vecteur à jour (publiée entre deux encodages), il
  calcule le vecteur localement et le met en cache (IndexedDB) : la fiche est immédiatement trouvable.
- Le modèle est identique côté script et navigateur (`Xenova/multilingual-e5-small`, quantification q8).

Changer de modèle : modifier `EMBEDDING_MODEL` dans `src/lib/canonical.ts`, puis `npm run embed -- --force`.
