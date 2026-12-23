# Sécurité, confidentialité et flux de données

## Périmètre

L'application traite uniquement des connaissances publiques et des données synthétiques.
Sont exclus et doivent être développés dans l'environnement Microsoft sécurisé : diagnostic de maturité client,
boussole IA contextualisée, collecte de données clients, collections nominatives associées à des clients, suivi
d'opportunités, business cases sur données réelles, références internes, CRM, documents de mission.

Contrôles qui matérialisent ce périmètre :

- `reference_type` n'accepte que `public` ou `synthetic` (`src/lib/schema.ts`) : une référence interne est
  rejetée à la lecture du Sheet comme à l'ingestion ;
- l'ingestion exige une source publique avec URL, et rejette domaines internes, SharePoint/OneDrive/Drive/Notion,
  adresses privées, URL signées, marqueurs « confidentiel / usage interne / NDA », e-mails, téléphones, IBAN
  (`src/lib/ingest/guards.ts`) ;
- depuis le 22 décembre 2026, les nouvelles fiches de la veille sont publiées sans validation humaine préalable
  (sauf preuve D). Ces contrôles automatiques sont donc le seul filtre avant la mise en ligne ; la relecture se
  fait après publication ;
- les sélections avertissent de ne pas utiliser de nom de client et restent dans le navigateur.

## Flux de données

| De → vers | Ce qui transite | Ce qui ne transite jamais |
|---|---|---|
| Veille → `/api/ingest` | JSON de références publiques, secret Bearer | données client, références internes |
| `/api/ingest` → Google Sheets | nouvelles fiches, publiées après contrôles | publication d'une fiche de preuve D |
| `/api/pipeline` → script Gmail | état et titres des fiches, y compris non publiées, secret Bearer (`SYNC_SECRET`) | accès sans secret, modification du classeur |
| Google Sheets → serveur | lecture par compte de service | accès depuis le navigateur |
| Serveur → navigateur | pages, index des fiches publiées | brouillons, fiches à vérifier, secrets |
| Hôte du modèle → navigateur | fichiers du modèle (≈135 Mo, une fois, mis en cache) | la requête |
| Navigateur | recherche calculée dans un Web Worker | envoi, journalisation, stockage de la requête |
| Bibliothèque → SharePoint | exports JSON/CSV, sens unique | connexion au tenant, synchronisation retour |

## Recherche locale : ce qui est garanti et vérifié

- La requête n'est ni dans l'URL (seuls les filtres y sont), ni dans `localStorage`/`sessionStorage`, ni dans une
  requête réseau. Elle passe de l'accueil au catalogue par une variable en mémoire.
- Le cache des vecteurs (IndexedDB) ne contient que des vecteurs de fiches, jamais de requêtes ; le cache des
  vecteurs de requêtes est en mémoire et disparaît à la fermeture de l'onglet.
- La CSP limite `connect-src` à l'origine du site et à l'hôte du modèle : le code de la page ne peut pas
  envoyer de données ailleurs.
- Test automatisé `tests/e2e/privacy.spec.ts` : saisie d'un marqueur unique, attente du mode hybride, puis
  vérification qu'aucune requête (URL, en-têtes, corps, WebSocket) ne le contient, que les hôtes contactés sont
  l'origine et Hugging Face uniquement, et que le stockage local ne le contient pas. Résultat : réussi.
- Pas d'analytics, pas de tracking, pas de journal de recherche. Les journaux serveur de l'ingestion et de la
  synchronisation ne contiennent que des compteurs.

Pour supprimer aussi la dépendance à Hugging Face (proxy d'entreprise, politique réseau) : héberger les fichiers du
modèle sur un hôte maîtrisé et définir `NEXT_PUBLIC_MODEL_HOST` ; la CSP n'autorise alors plus que cet hôte.

## Authentification et autorisations

- Consultation : `ACCESS_MODE=password`, mot de passe partagé, cookie de session signé HMAC-SHA256, `HttpOnly`,
  `Secure`, `SameSite=Lax`, 12 h. Limitation des tentatives (10/min par IP et par instance).
- Endpoints machine : secrets Bearer distincts (`INGEST_SECRET`, `SYNC_SECRET`, `CRON_SECRET`), comparés en temps
  constant, refusés s'ils font moins de 16 caractères.
- Compte de service Google sans rôle de projet, avec accès Éditeur au seul classeur ; classeur jamais partagé publiquement.
- Évolution vers Microsoft Entra ID : remplacer `src/proxy.ts` (vérification du cookie) par une session OIDC
  (Auth.js, fournisseur `microsoft-entra-id`), restreinte au tenant et éventuellement à un groupe. Le reste de
  l'application ne dépend que de « l'utilisateur est authentifié » et ne change pas.

## Secrets

- Uniquement dans les variables d'environnement serveur (Vercel *Sensitive*, `.env.local` ignoré par Git).
- Aucune variable secrète n'est préfixée `NEXT_PUBLIC_` ; le test `api.spec.ts` vérifie que les bundles JavaScript
  ne contiennent aucun des secrets de test.
- Ne jamais transmettre un secret par chat, ticket ou e-mail.

## En-têtes et contenus

CSP (`default-src 'self'`, `connect-src` restreint, `frame-ancestors 'none'`, `object-src 'none'`),
`Referrer-Policy: no-referrer`, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Permissions-Policy`,
`X-Robots-Tag: noindex`. Les contenus importés sont rendus par React (échappés), jamais injectés en HTML brut ;
la newsletter échappe chaque champ ; les CSV neutralisent les formules (`=`, `+`, `-`, `@`).

Limite : la CSP autorise `'unsafe-inline'` pour les scripts (scripts d'hydratation de Next.js sans nonce).
Passer aux nonces imposerait un rendu dynamique de toutes les pages ; à envisager avant une ouverture large.

## Avant un déploiement auprès des équipes

- Vérifier les conditions d'hébergement professionnel (le plan Vercel Hobby est réservé à un usage non commercial).
- Faire valider par la DSI l'usage de Google Sheets et du téléchargement de modèle depuis Hugging Face, ou
  auto-héberger le modèle.
- Remplacer le mot de passe partagé par Entra ID.
- Ne présenter l'application ni comme approuvée par le cabinet, ni ses références comme des missions du cabinet.
