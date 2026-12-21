# Limites connues et travaux restants

## À connecter par l'administrateur

- Google Sheets : branché le 21 décembre 2026 (classeur « AI Use Case Library », compte de service sans rôle).
  Il contient encore le jeu synthétique ; `npm run sheets:purge -- --yes` le retire.
- Veille ChatGPT : modes Gmail + Apps Script et GPT avec action documentés mais non testés (comptes requis).
- Références réelles : aucune. Le catalogue ne contient que des fiches synthétiques ; les références publiques
  doivent être ajoutées après vérification effective de leurs sources.

## État des vérifications (21 décembre 2026)

- 40 tests unitaires, 22/22 requêtes de pertinence (MRR 0,92), 16 tests Playwright réussis contre la production
  branchée sur Google Sheets, dont le contrôle réseau de confidentialité.
- Parcours vérifié sur le vrai classeur : structure créée par `sheets:setup`, ingestion réelle (ligne de commande
  et API), seconde ingestion classée « inchangée », API refusée sans secret (401), recalcul incrémental d'un seul
  vecteur, fiche passée en « publiée » visible dès la synchronisation, puis « archivée » et retirée (404) dès la
  synchronisation suivante. La fiche de test a ensuite été supprimée du classeur.
- Test de charge à 1 000 fiches : recherche en 2,3 ms (médiane), 4,2 ms (p95), hors encodage de la requête (≈ 30 ms).

## Limites fonctionnelles

- Premier chargement du sémantique : ≈ 135 Mo de modèle (mis en cache ensuite). Sur un réseau d'entreprise filtrant
  Hugging Face, la recherche reste textuelle tant que le modèle n'est pas auto-hébergé (`NEXT_PUBLIC_MODEL_HOST`).
- Les fiches publiées entre deux exécutions de `npm run embed` sont encodées dans chaque navigateur (quelques
  secondes pour quelques fiches, davantage pour des centaines).
- Une modification du classeur sans appel à `/api/sync` est visible au plus tard après 5 minutes (TTL et ISR) ;
  le cron quotidien appelle `/api/sync`, sinon le déclencher à la main pour une prise en compte immédiate.
- Limitation de débit en mémoire par instance (pas globale).
- Le schéma JSON exporté (`docs/ingestion.schema.json`) décrit certains champs prétraités de façon permissive ;
  la validation de référence est celle de l'API (messages d'erreur détaillés en HTTP 422).
- Détection de doublons côté serveur par similarité lexicale, pas sémantique.
- CSP avec `'unsafe-inline'` pour les scripts (voir `securite.md`).
- Sélections non synchronisées entre appareils (par conception, addendum).
- Le test de confidentialité télécharge le modèle : il est exclu de la CI GitHub et s'exécute en local.

## Hors périmètre (préparé, non développé)

Export PowerPoint, collections collaboratives authentifiées, Entra ID (point d'extension : `src/proxy.ts`),
assistant RAG, recommandations contextualisées, simulateurs de business case, cartographie de maturité, analytics,
suivi d'opportunités et CRM (ces derniers relèvent de l'environnement Microsoft sécurisé, voir addendum).
