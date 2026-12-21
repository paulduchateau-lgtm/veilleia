# Brancher la veille hebdomadaire ChatGPT

La veille produit chaque lundi un JSON conforme à `docs/ingestion.schema.json`
(exemple complet : `docs/examples/ingest-example.json`). Ce JSON est envoyé à `POST /api/ingest`, qui :

1. vérifie le secret (`Authorization: Bearer <INGEST_SECRET>`), la taille (1 Mo max) et le débit ;
2. valide le schéma (Zod) et rejette tout contenu hors périmètre public : URL d'intranet, SharePoint, Drive,
   adresses privées, URL signées, mentions « confidentiel » / « usage interne », e-mails, téléphones, IBAN ;
3. calcule un identifiant stable si la veille n'en fournit pas (entreprise + source + titre) : renvoyer le même JSON
   ne crée rien de nouveau (`unchanged`) ;
4. détecte les doublons : même source pour la même entreprise, ou même entreprise + même processus + contenu proche.
   Un doublon probable est **rejeté et signalé**, jamais fusionné. Deux projets distincts d'une même entreprise sont acceptés ;
5. écrit les fiches au statut `to_review`, l'édition au statut `draft`. **Rien n'est publié sans validation humaine.**
   Une fiche déjà publiée ou archivée n'est jamais modifiée par l'ingestion.

Réponse : listes `inserted`, `updated`, `unchanged`, `rejected` (avec motifs), `warnings`.

> On ne suppose pas que la tâche ChatGPT peut appeler une URL arbitraire. Les trois modes ci-dessous vont du plus
> simple au plus automatisé. Seul le mode 1 a été testé de bout en bout dans ce dépôt (CLI et API, sans Sheet réel) ;
> les modes 2 et 3 sont à valider avec vos comptes.

## Consigne à ajouter à la tâche ChatGPT

Ajouter à la fin de la consigne existante :

```text
En plus de la newsletter, produis un bloc JSON unique, valide, conforme au schéma "AI Use Case Library — ingestion 1.0" :
- "schema_version": "1.0", "edition" (id "ED-AAAA-SS", edition_date du lundi, title, executive_summary,
  market_signals, commercial_recommendations, demo_priorities, research_period_start/end, limitations, use_case_ids: [])
- "use_cases": une entrée par référence retenue, avec au moins une source publique vérifiable (source_url).
Règles : uniquement des informations publiques ; aucune donnée client, aucune référence interne ; laisse null toute
information non documentée ; evidence_level A/B/C/D selon la grille ; primary_kpi_type "volume_processed" pour un
volume, "time_saving" pour un gain de temps (jamais "cost_saving" sans montant documenté) ; primary_kpi_claim
"documented" uniquement pour une source indépendante ; maturity "pilot" pour un pilote ; codes de taxonomie :
industry, business_function, business_process, ai_technologies (listes fournies).
N'inclus ni "id" ni "status" : la bibliothèque les attribue.
```

Joindre à la consigne la liste des codes de taxonomie (`src/lib/taxonomy.ts` ou onglet `Taxonomie`).

## Mode 1 — Import manuel (5 minutes par semaine)

La tâche envoie le JSON par e-mail (ou il est copié depuis ChatGPT). Un administrateur l'enregistre puis :

```bash
npm run import -- veille-2026-52.json --dry-run    # rapport sans écriture
npm run import -- veille-2026-52.json              # écriture dans Google Sheets
```

Ou via l'API du site déployé (même contrôle que l'automatisation) :

```bash
INGEST_SECRET=... npm run import -- veille.json --remote https://<site>
```

## Mode 2 — Gmail + Google Apps Script (automatique, sans serveur supplémentaire)

La tâche ChatGPT envoie déjà la newsletter par Gmail. Elle peut envoyer en plus le JSON à votre propre adresse,
avec un objet fixe (ex. `[AUCL-INGEST]`). Un script Apps Script, attaché au classeur, relève ces messages chaque
heure et les poste à `/api/ingest`.

1. Dans le classeur : *Extensions → Apps Script*, coller `docs/apps-script/ingest-from-gmail.gs`.
2. *Paramètres du projet → Propriétés du script* : `INGEST_URL` (`https://<site>/api/ingest`) et `INGEST_SECRET`.
3. Exécuter `installTrigger` une fois (autorisations Gmail et réseau demandées par Google).
4. Les messages traités reçoivent le libellé `aucl-traite` ; le rapport d'ingestion est renvoyé par e-mail à l'expéditeur.

Seuls les messages venant de l'adresse configurée (`ALLOWED_SENDER`) sont pris en compte.

## Mode 3 — GPT personnalisé avec action

Si la veille tourne dans un GPT personnalisé qui accepte des actions, déclarer l'action avec
`docs/openapi-ingest.yaml` et une authentification *API Key* de type *Bearer* contenant `INGEST_SECRET`.
Les tâches planifiées de ChatGPT ne déclenchent pas toujours les actions des GPT personnalisés : vérifier ce point
avec votre offre avant de retenir ce mode.

## Écriture directe dans Google Sheets (alternative)

Un outil tiers (Make, Zapier, Apps Script) peut ajouter des lignes directement dans les onglets, en respectant les
en-têtes (voir onglet `Instructions`). Les fiches doivent alors être créées avec `status = to_review` et
`reference_type = public`. Cette voie contourne les contrôles de `/api/ingest` (doublons, contenus internes) :
la préférer seulement si l'API est inaccessible.

## Newsletter

Le HTML de chaque édition est disponible sur `/editions/<id>` (bouton *Télécharger le HTML newsletter*) ou
`GET /api/newsletter/<id>` : 680 px, styles en ligne, tableaux, sans image distante ni JavaScript. La tâche
ChatGPT peut continuer à envoyer sa newsletter ; les liens vers les fiches suivent le format
`https://<site>/use-cases/<slug>` (le slug est renvoyé dans le rapport d'ingestion).
