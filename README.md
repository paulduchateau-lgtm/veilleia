# AI Use Case Library

Moteur de recherche de retours d'expérience documentés sur les usages de l'IA dans les processus métier.
Destiné aux consultants Data & IA pour préparer un rendez-vous, qualifier une opportunité ou repérer un démonstrateur.

Le catalogue ne contient que des références publiques et des données synthétiques. La recherche s'exécute
dans le navigateur : la requête saisie n'est jamais envoyée à un serveur ni à un fournisseur d'IA.

Déploiement : https://ai-use-case-library.vercel.app (accès par mot de passe, jeu synthétique tant que Google Sheets
n'est pas branché).

## Ce que fait l'application

| Page | Rôle |
|---|---|
| `/` Explorer | Recherche en langage naturel, indicateurs réels du catalogue, accès par fonction et secteur, dernière veille, démonstrateurs prioritaires |
| `/use-cases` Catalogue | Recherche hybride, 8 filtres combinables (dans l'URL), tri, vue cartes ou liste, sélection multiple, export |
| `/use-cases/[slug]` Fiche | Sections A à J (synthèse, avant/après, solution, valeur, faisabilité, transposition, démonstrateur, opportunités, sources, cas similaires), impression, synthèse avant-vente copiable |
| `/demos` | Démonstrateurs, effort estimé, statut |
| `/editions` | Historique de la veille hebdomadaire, export HTML de la newsletter |
| `/collections` | Sélections locales au navigateur pour préparer un rendez-vous |
| `/methodologie` | Niveaux de preuve, nature des informations, flux de données |
| `/admin` | État de la synchronisation et lignes rejetées |

## Démarrage rapide

```bash
npm install          # copie aussi les binaires WASM d'ONNX Runtime dans public/ort/
npm run dev          # http://localhost:3000, jeu de données synthétique
```

Sans configuration Google, l'application tourne sur le jeu synthétique de `data/synthetic/` (32 fiches fictives).

## Architecture

```text
Veille ChatGPT (lundi) ──JSON──▶ POST /api/ingest ──▶ Google Sheets (statut to_review)
                                                         │  validation éditoriale (published)
                                                         ▼
GitHub Action (lundi) ── npm run embed ──▶ onglet _embeddings (index sémantique incrémental)
                                                         │
Vercel Cron (quotidien) / POST /api/sync ─────────────▶ Serveur Next.js (validation Zod, cache)
                                                         │  /api/search-index (fiches publiées + vecteurs)
                                                         ▼
                                      Navigateur : Web Worker (MiniSearch + modèle local + RRF)
```

- Source de vérité : Google Sheets, lu côté serveur par un compte de service. Adaptateur interchangeable
  (`src/lib/data/sheets-source.ts`, `synthetic.ts`) : un adaptateur PostgreSQL produirait les mêmes `RawTables`.
- Recherche : texte (MiniSearch, synonymes métier FR/EN, tolérance aux fautes) et sens
  (`Xenova/multilingual-e5-small`, Transformers.js, WASM), fusionnés par Reciprocal Rank Fusion.
  Sans modèle (proxy, poste lent, refus), la recherche textuelle prend le relais.
- Pas de base de données supplémentaire : les embeddings sont stockés dans un onglet technique du Sheet.

## Commandes

| Commande | Effet |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm test` | Tests unitaires (Vitest) |
| `npm run test:relevance` | 22 requêtes métier et leurs résultats attendus |
| `npm run test:e2e` | Parcours Playwright, dont le contrôle réseau de confidentialité |
| `npm run embed` | Encode les fiches nouvelles ou modifiées (hash du contenu) |
| `npm run sheets:setup` | Crée la structure du Google Sheets (onglets, listes, instructions) |
| `npm run sheets:seed` / `sheets:purge -- --yes` | Charge / supprime les données de démonstration dans le Sheet |
| `npm run sheets:template` | Génère `templates/ai-use-case-library.xlsx` (modèle à importer) |
| `npm run import -- fichier.json [--dry-run]` | Importe un JSON de veille |
| `npm run schema:export` | Régénère `docs/ingestion.schema.json` |

## Documentation

- [Installation](docs/installation.md) : Google Cloud, Google Sheets, Vercel, variables d'environnement
- [Administration](docs/administration.md) : cycle éditorial, publication, taxonomie, données de démonstration
- [Synchronisation](docs/synchronisation.md) : cron, déclenchement manuel, index incrémental
- [Brancher la veille ChatGPT](docs/veille-chatgpt.md) : schéma JSON, exemple, trois modes d'intégration
- [Kit pour la veille](docs/kit-veille.md) : schéma, exemple, codes de taxonomie, URL, script Gmail et ses propriétés
- [Sécurité et flux de données](docs/securite.md) : frontières, CSP, secrets, évolution vers Entra ID
- [Décisions techniques](docs/decisions.md) : choix d'architecture et évaluation du modèle local
- [Services et coûts](docs/services-et-couts.md)
- [Limites connues](docs/limites.md)

## Avertissements

Prototype indépendant. Il n'est approuvé par aucun cabinet ni éditeur et n'utilise aucun branding officiel.
Les fiches synthétiques sont marquées « Synthétique » et suffixées « (fictif) » : elles ne sont pas citables.
