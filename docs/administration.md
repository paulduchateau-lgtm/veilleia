# Administration éditoriale

L'onglet Instructions du classeur reprend ces règles pour les éditeurs.

## Cycle de vie d'une fiche

| Statut | Visible sur le site | Usage |
|---|---|---|
| `draft` | non | fiche en préparation |
| `to_review` | non | à vérifier ; la veille y place les fiches de niveau de preuve D |
| `published` | oui (sauf preuve D) | fiche en ligne ; statut des nouvelles fiches de la veille |
| `archived` | non | retirée du catalogue, conservée |

Les nouvelles fiches de la veille sont publiées et visibles dès l'ingestion, sans relecture préalable. Les relire
ensuite, à partir du rapport reçu par e-mail :

1. Ouvrir la ligne dans `Use_cases`. Vérifier chaque source de l'onglet `Sources` (lien ouvert,
   chiffre présent dans la source, date). Renseigner `verification_date` et `last_verified_at`.
2. Ajuster `evidence_level`, `primary_kpi_type` et `primary_kpi_claim` selon ce que la source établit réellement.
3. Si la fiche ne tient pas, passer `status` à `archived`. Pour publier une fiche `to_review`, passer `status` à
   `published` et renseigner `published_at`.
4. Ces modifications manuelles apparaissent à la prochaine synchronisation (quotidienne), ou immédiatement :
   `curl -X POST -H "Authorization: Bearer $SYNC_SECRET" https://<site>/api/sync`.
5. Pour l'édition de la veille (`Editions`), passer `status` de `draft` à `published`.

Retirer une fiche : `status = archived`. Elle disparaît des résultats, des éditions et des exports à la synchronisation.

## Règles de qualité

- Laisser vide ce qui n'est pas documenté. Le site affiche « Information non disponible ».
- Un volume traité (`volume_processed`) n'est pas un gain ; un gain de temps (`time_saving`) n'est pas une économie (`cost_saving`).
- `documented` uniquement pour un chiffre établi par une source de niveau A ; `declared` sinon ; `estimated` pour une extrapolation.
- Les pilotes portent `maturity = pilot` et ne sont jamais décrits comme industrialisés.
- `reference_type` : `public` ou `synthetic`. Aucune référence interne n'est admise (le modèle de données la refuse).
- Ne jamais modifier `id`. Le `slug` forme l'URL permanente : le changer casse les liens existants.

Les lignes invalides sont ignorées (le reste du catalogue est publié) et listées dans `/admin` avec le motif.

## Taxonomie

L'onglet `Taxonomie` complète les valeurs par défaut de `src/lib/taxonomy.ts` :

- ajouter une ligne (`category`, `value` en snake_case, `label`) crée une valeur disponible dans les filtres ;
- modifier `label` renomme l'affichage sans toucher aux fiches ;
- `active = FALSE` retire la valeur des filtres.

Après ajout d'une valeur, relancer `npm run sheets:setup` pour mettre à jour les listes déroulantes de `Use_cases`.

## Données de démonstration

Les 32 fiches synthétiques portent `reference_type = synthetic`, le suffixe « (fictif) » et un badge « Synthétique ».

- Les masquer sans les supprimer : variable `HIDE_SYNTHETIC=true` dans Vercel.
- Les supprimer du classeur : `npm run sheets:purge -- --yes` (suppression définitive des lignes synthétiques et de
  leurs sources, démonstrateurs, éditions et embeddings). Faire une copie du classeur avant (*Fichier → Créer une copie*).

## Exports vers SharePoint

Depuis le catalogue (sélection), une fiche ou une sélection :

- `GET /api/export?format=json[&ids=...]` : JSON versionné (`schema_version`), fiches publiées, sources imbriquées ;
- `GET /api/export?format=csv[&ids=...]` : CSV UTF-8 compatible Microsoft Lists (colonne `Title` en tête) ;
- `GET /api/export?format=sources-csv` : sources, une ligne par source, avec `use_case_id`.

Import dans Microsoft Lists : *Nouvelle liste → À partir d'un fichier CSV*. Les identifiants `id` sont stables :
un import ultérieur peut servir de clé de mise à jour. Le flux est unidirectionnel (bibliothèque → SharePoint) ;
l'application ne se connecte à aucun tenant.
