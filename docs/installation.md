# Installation

## 1. Prérequis

- Node.js 20 ou plus récent (développé avec Node 24), npm.
- Un compte Google Cloud (gratuit) pour le compte de service.
- Un compte Vercel (le plan Hobby suffit pour un prototype ; vérifier ses conditions pour un usage professionnel).

## 2. Lancer en local

```bash
git clone <dépôt> && cd ai-use-case-library
npm install
cp .env.example .env.local      # puis compléter
npm run dev
```

Sans identifiants Google, l'application utilise le jeu synthétique. Avec `SITE_PASSWORD` vide et
`ACCESS_MODE` vide, le site est ouvert (pratique en local).

## 3. Créer le compte de service Google

1. Console Google Cloud → créer un projet (ex. `ai-use-case-library`).
2. *API et services* → *Bibliothèque* → activer Google Sheets API.
3. *IAM et administration* → *Comptes de service* → créer un compte, sans rôle de projet (droits minimaux).
4. Onglet *Clés* → *Ajouter une clé* → JSON. Conserver le fichier hors du dépôt.
5. Encoder la clé pour une variable d'environnement :

   ```bash
   base64 -i cle-compte-service.json | tr -d '\n'
   ```

   Copier le résultat dans `GOOGLE_SERVICE_ACCOUNT_JSON_BASE64` (dans `.env.local` et dans Vercel), puis supprimer
   le fichier JSON local s'il n'est plus utile. Ne jamais le coller dans un chat, un ticket ou un commit.

## 4. Créer le Google Sheets

Deux options.

Option A : script (recommandé).

1. Créer un classeur vide dans Google Drive. Ne pas le partager publiquement.
2. *Partager* → ajouter l'adresse du compte de service (`...@...iam.gserviceaccount.com`) en Éditeur.
   C'est le seul partage nécessaire.
3. Renseigner `GOOGLE_SHEETS_ID` (l'identifiant dans l'URL du classeur) dans `.env.local`.
4. Exécuter (ces scripts lisent `.env.local`) :

   ```bash
   npm run sheets:setup    # onglets, en-têtes, listes déroulantes, formats, Instructions, taxonomie
   npm run sheets:seed     # facultatif : charge les 32 fiches synthétiques
   npm run embed           # calcule l'index sémantique dans l'onglet _embeddings
   ```

Option B : modèle à importer. `templates/ai-use-case-library.xlsx` (vide) ou `-demo.xlsx` (jeu synthétique) :
dans Google Sheets, *Fichier → Importer → Importer* le fichier en « Remplacer la feuille de calcul ». Partager
ensuite avec le compte de service comme ci-dessus, puis lancer `npm run sheets:setup` (idempotent) pour poser les
formats texte et `npm run embed`.

## 5. Déployer sur Vercel

1. Importer le dépôt GitHub dans Vercel (framework détecté : Next.js). Aucun réglage de build particulier.
2. *Settings → Environment Variables* (Production et Preview) :

   | Variable | Valeur |
   |---|---|
   | `GOOGLE_SHEETS_ID` | identifiant du classeur |
   | `GOOGLE_SERVICE_ACCOUNT_JSON_BASE64` | clé encodée (étape 3) |
   | `SITE_PASSWORD` | mot de passe partagé de consultation |
   | `SESSION_SECRET`, `INGEST_SECRET`, `SYNC_SECRET`, `CRON_SECRET` | `openssl rand -base64 32` chacun |

   Marquer ces variables comme *Sensitive*. Elles ne sont lues que côté serveur.
3. Redéployer. Le cron défini dans `vercel.json` appelle `/api/sync` chaque jour à 6 h UTC (limite du plan Hobby :
   une exécution quotidienne).
4. Vérifier `/api/health`, se connecter, puis `/admin` : la source doit indiquer « Google Sheets ».

Avec la CLI :

```bash
vercel link
vercel env add SITE_PASSWORD production     # la valeur est saisie dans le terminal, pas en argument
vercel --prod
```

## 6. Action GitHub d'encodage (facultatif, recommandé)

`.github/workflows/embeddings.yml` encode chaque lundi les fiches nouvelles ou modifiées puis synchronise le site.
Dans GitHub : *Settings → Secrets and variables → Actions* :

- secrets `GOOGLE_SHEETS_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON_BASE64`, `SYNC_SECRET` ;
- variable `SITE_URL` (ex. `https://ai-use-case-library.vercel.app`).

Sans cette action, les fiches sans vecteur à jour sont encodées dans le navigateur de chaque utilisateur
(puis mises en cache localement) : la recherche reste fonctionnelle, avec un délai au premier chargement.
