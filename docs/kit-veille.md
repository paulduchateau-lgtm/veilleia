# Kit pour la veille ChatGPT

Ce que la tâche de veille hebdomadaire doit connaître pour alimenter la bibliothèque. La procédure complète
(trois modes d'envoi, consigne à ajouter à la tâche) est dans `veille-chatgpt.md`.

| Élément | Emplacement | Utilité |
|---|---|---|
| Schéma d'ingestion | `docs/ingestion.schema.json` | Format exact du JSON accepté par `/api/ingest` |
| Exemple valide | `docs/examples/ingest-example.json` | Modèle à recopier |
| Codes de classification | `docs/taxonomie.json` | Codes de secteur, fonction, processus, technologie et valeurs des listes fermées |
| URL du site | `https://ai-use-case-library.vercel.app` | Liens permanents vers les fiches |
| Script de relève Gmail | `docs/apps-script/ingest-from-gmail.gs` | Poste à l'API les JSON reçus par e-mail |

`docs/taxonomie.json` est généré depuis `src/lib/taxonomy.ts` et `src/lib/schema.ts` par `npm run schema:export`,
en même temps que le schéma. Des valeurs ajoutées dans l'onglet Taxonomie du classeur sont aussi acceptées.

## Liens vers la bibliothèque

- Fiche : `https://ai-use-case-library.vercel.app/use-cases/<slug>`. Le slug est renvoyé dans le rapport
  d'ingestion ; les nouvelles fiches sont visibles aussitôt, sauf celles de niveau de preuve D.
- Édition : `https://ai-use-case-library.vercel.app/editions/<id>`.
- Bibliothèque : `https://ai-use-case-library.vercel.app/use-cases`.

Le site est protégé par mot de passe : les lecteurs de la newsletter doivent le connaître.

## Adresse Gmail de réception

La tâche ChatGPT envoie chaque lundi deux e-mails : la newsletter HTML, et le JSON d'ingestion avec l'objet
`[AUCL-INGEST] ED-AAAA-SS`, adressé au compte Gmail qui possède le classeur. Le script Apps Script, lié au classeur,
lit cette boîte. L'adresse n'est pas écrite dans ce dépôt public : elle se règle dans la propriété `ALLOWED_SENDER`.

## Mise en service du script

Avec le compte Google qui possède le classeur et reçoit la veille :

1. Dans le classeur : *Extensions → Apps Script*, remplacer le contenu par `docs/apps-script/ingest-from-gmail.gs`,
   puis enregistrer.
2. *Paramètres du projet → Propriétés du script* :

   | Propriété | Valeur |
   |---|---|
   | `INGEST_URL` | `https://ai-use-case-library.vercel.app/api/ingest` |
   | `INGEST_SECRET` | la valeur de `INGEST_SECRET` configurée dans Vercel |
   | `ALLOWED_SENDER` | l'adresse Gmail qui envoie la veille |
   | `SYNC_SECRET` | la valeur de `SYNC_SECRET` configurée dans Vercel : active le contrôle du site |
   | `MAX_SILENCE_DAYS` | facultatif : jours sans veille avant alerte (8 par défaut, 14 au plus) |

   Les secrets n'existent que dans Vercel et dans ces propriétés, jamais dans le code ni dans GitHub.
3. Exécuter `installTrigger` et accepter les autorisations demandées par Google (Gmail, classeur, réseau). La
   fonction supprime tout déclencheur existant avant d'en créer un : il n'y en a jamais deux.
4. Exécuter `checkSetup` : le journal affiche le compte qui exécute le script, le propriétaire du classeur, la
   présence des propriétés (sans leur valeur) et le nombre de déclencheurs, puis « Configuration correcte » ou ce
   qu'il faut corriger.
5. Pour un essai immédiat, s'envoyer un e-mail `[AUCL-INGEST] ED-2026-90` avec un JSON en pièce jointe, puis
   exécuter `processInbox`.

## Contrôle de l'expéditeur

Chaque message est vérifié avant tout envoi à l'API :

- l'adresse du champ From doit être `ALLOWED_SENDER` ;
- quand `ALLOWED_SENDER` est le compte du script (cas normal : ChatGPT envoie depuis ce compte vers lui-même), le
  message doit figurer dans ses messages envoyés, ce qu'un e-mail falsifié venu de l'extérieur ne peut pas faire ;
- pour un autre expéditeur, l'en-tête Authentication-Results doit indiquer `dmarc=pass` pour son domaine.

Un message refusé n'est pas transmis : le fil passe en `aucl-erreur` et une alerte est envoyée.

## Surveillance

À la fin de chaque relève horaire, le script contrôle la suite de la chaîne :

1. **La veille arrive** : alerte si aucun message vérifié n'est arrivé depuis `MAX_SILENCE_DAYS` jours, en signalant
   un éventuel message dans les spams.
2. **Les fiches sont en ligne** : `GET /api/pipeline` relit le classeur et consulte le site par son URL publique
   (catalogue servi, 20 pages ouvertes au plus par contrôle). Un e-mail confirme les nouvelles fiches une fois leur
   page ouverte avec le bon titre. Les lignes rejetées et les fiches publiées de preuve D sont signalées.
3. **Le site suit le classeur** : si une fiche manque, reste en ligne après sa suppression ou affiche un ancien titre,
   le script appelle `/api/sync`, contrôle à nouveau et n'alerte que si l'écart persiste.

Une alerte part quand la situation change, puis tous les 3 jours tant qu'elle dure ; un e-mail signale le retour à la
normale. Sans `SYNC_SECRET`, seul le premier contrôle est actif. Un échec de la surveillance n'affecte pas l'ingestion.

Mettre à jour un script déjà installé : remplacer son contenu, ajouter `SYNC_SECRET`, puis exécuter `checkSetup`. Le
déclencheur existant reste valable.

## Rapport et comportement en cas d'échec

- Succès (HTTP 2xx) : rapport par e-mail avec le mode (écrit ou simulation), l'édition, le nombre de fiches
  créées, mises à jour, inchangées et rejetées (avec les motifs), les avertissements, l'URL de chaque
  nouvelle fiche et le lien vers le classeur. Le fil reçoit `aucl-traite` quand tous ses messages ont réussi.
- Erreur temporaire (429, 5xx, réseau) : rien n'est marqué, nouvelle tentative chaque heure, alerte au premier
  échec ; après 24 tentatives le fil passe en `aucl-erreur`.
- Erreur définitive (pas de JSON lisible, 400, 401, 403, 413, 422) : `aucl-erreur` et e-mail qui traduit la
  réponse de l'API (secret refusé, champs non conformes, etc.). Retirer ce libellé relance le traitement.

L'API est idempotente : une nouvelle tentative ne crée pas de doublon, et une fiche déjà présente revient en
« inchangée ».
