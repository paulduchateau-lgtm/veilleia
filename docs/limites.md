# Limites connues et travaux restants

## À connecter par l'administrateur

- Google Sheets réel : le code, les scripts et les tests sont prêts, mais aucun classeur n'a été branché (il faut
  un compte de service et un classeur ; voir `installation.md`). Le déploiement tourne sur le jeu synthétique
  (`/admin` l'indique). L'écriture effective via l'API Google n'a donc pas été testée contre un vrai classeur ;
  la planification d'ingestion (idempotence, doublons, statuts) est testée en mémoire.
- Veille ChatGPT : modes Gmail + Apps Script et GPT avec action documentés mais non testés (comptes requis).
- Références réelles : aucune. Le catalogue ne contient que des fiches synthétiques ; les références publiques
  doivent être ajoutées après vérification effective de leurs sources.

## État des vérifications (21 décembre 2026)

- 39 tests unitaires, 22/22 requêtes de pertinence (MRR 0,92), 15 tests Playwright réussis en local et contre la
  production, dont le contrôle réseau de confidentialité.
- Test de charge à 1 000 fiches : recherche en 2,3 ms (médiane), 4,2 ms (p95), hors encodage de la requête (≈ 30 ms).

## Limites fonctionnelles

- Premier chargement du sémantique : ≈ 135 Mo de modèle (mis en cache ensuite). Sur un réseau d'entreprise filtrant
  Hugging Face, la recherche reste textuelle tant que le modèle n'est pas auto-hébergé (`NEXT_PUBLIC_MODEL_HOST`).
- Les fiches publiées entre deux exécutions de `npm run embed` sont encodées dans chaque navigateur (quelques
  secondes pour quelques fiches, davantage pour des centaines).
- Cache du catalogue par instance serverless : après une synchronisation, une autre instance peut servir l'ancienne
  version jusqu'à 5 minutes.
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
