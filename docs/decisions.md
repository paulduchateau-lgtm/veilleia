# Décisions techniques

## Recherche sémantique dans le navigateur (addendum sécurité)

**Choix** : embeddings de la requête calculés dans le navigateur (Transformers.js 4, ONNX Runtime WASM, Web Worker),
similarité cosinus locale contre les vecteurs précalculés des fiches, recherche textuelle locale (MiniSearch),
fusion RRF (k = 60). Aucun fournisseur d'IA externe n'est appelé, ni par le navigateur, ni par le serveur.

**Modèle** : `Xenova/multilingual-e5-small`, quantifié q8.

| Critère | Mesure |
|---|---|
| Langues | multilingue (FR et EN testés : « predictive maintenance on rolling stock » trouve la fiche française) |
| Dimension | 384 |
| Téléchargement initial | 118 Mo (modèle) + 17 Mo (tokenizer) + 14 à 27 Mo (WASM ONNX servi par le site) |
| Cache | Cache API du navigateur (modèle) et IndexedDB (vecteurs de fiches calculés localement) |
| Chargement à froid | ≈ 60 s sur la connexion de test, puis quelques secondes depuis le cache |
| Encodage d'une requête | ≈ 30 ms (Node, q8) ; du même ordre dans Chrome desktop |
| Recherche sur 1 000 fiches | médiane 2,3 ms, p95 4,2 ms (texte + cosinus + fusion, hors encodage) |
| Pertinence (22 requêtes métier) | 22/22 réussies, MRR 0,92 |

Alternatives écartées : `paraphrase-multilingual-MiniLM-L12-v2` (même poids, qualité FR plus faible en recherche
asymétrique question/passage) ; modèles plus gros (`multilingual-e5-base`, EmbeddingGemma) : 2 à 3 fois plus lourds,
inadaptés à un poste professionnel sans GPU.

**Compatibilité navigateurs** : WebAssembly SIMD et Web Workers modules : Chrome/Edge ≥ 91, Firefox ≥ 89,
Safari ≥ 16.4. Sans isolation cross-origin, ONNX tourne sur un seul thread, ce qui suffit pour une requête courte.
En cas d'échec (proxy bloquant Hugging Face, mémoire, navigateur ancien, option « économie de données »), l'interface
l'indique et la recherche textuelle reste disponible. L'utilisateur peut désactiver le sémantique.

**Calibrage** : les similarités E5 sont tassées (0,78 à 0,88). Une fenêtre fixe renvoyait tout le catalogue ; la
fenêtre est donc relative à l'écart entre le meilleur score et la médiane (`src/lib/search/engine.ts`), et la
longue traîne BM25 est coupée à 18 % du meilleur score. Les paramètres sont couverts par `npm run test:relevance`.

**Pertinence affichée** : jamais de pourcentage. Chaque résultat explique ses correspondances par champ
(« Problématique : « commandes », « ressaisir » ») ou indique une proximité de sens sans terme commun, avec le
processus et la fonction de la fiche.

## Données

- **Google Sheets comme source** (cahier des charges), lu par l'API REST avec un JWT de compte de service signé
  en Node (pas de SDK Google : dépendance plus légère).
- **Pas de base supplémentaire.** Les vecteurs sont dans l'onglet `_embeddings` (base64 Float32, ≈2 Ko par fiche,
  sous la limite de 50 000 caractères par cellule).
- **Cache** : mémoire par instance + ISR, plutôt que le cache de données Next (`unstable_cache`) qui refuse les
  entrées de plus de 2 Mo, taille atteinte vers 300 fiches avec leurs vecteurs.
- **Adaptateurs** : `RawTables` est le contrat entre source et application ; PostgreSQL = un nouvel adaptateur.
- **Encodage des fiches hors Vercel** (script Node / action GitHub) : `onnxruntime-node` dépasse la taille
  raisonnable d'une fonction serverless. Le navigateur comble les trous entre deux encodages.

## Interface

- Next.js 16 (App Router), React 19, Tailwind 4, Lucide, Geist. Composants écrits sur mesure plutôt que shadcn/ui :
  peu de composants interactifs, et une direction éditoriale spécifique.
- Sélections en `localStorage` via un store (`src/lib/collections.ts`) dont l'interface peut être branchée plus
  tard sur un stockage authentifié.
- Les filtres sont dans l'URL (partageable) ; la requête n'y est jamais, conformément à l'addendum qui prévaut sur
  l'exigence initiale d'URL conservant la recherche.

## Ingestion

- Identifiant stable dérivé (entreprise normalisée + URL canonique de la première source + titre) quand la veille
  n'en fournit pas : idempotence sans état côté veille.
- Doublons : URL canonique + entreprise, ou entreprise + processus + similarité lexicale. La similarité sémantique
  côté serveur demanderait un modèle serveur ; elle est remplacée par une similarité lexicale et, en cas de doute,
  par un avertissement pour l'éditeur.
- Limitation de débit en mémoire par instance (suffisant à ce volume) ; le pare-feu Vercel peut la compléter.
