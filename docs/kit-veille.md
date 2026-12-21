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
  d'ingestion ; une fiche n'est visible qu'une fois passée en `published` dans le classeur puis synchronisée.
- Édition : `https://ai-use-case-library.vercel.app/editions/<id>`.
- Bibliothèque : `https://ai-use-case-library.vercel.app/use-cases`.

Le site est protégé par mot de passe : les lecteurs de la newsletter doivent le connaître.

## Adresse Gmail de réception

Le JSON est envoyé par e-mail, objet contenant `[AUCL-INGEST]`, à l'adresse Gmail du compte Google qui possède le
classeur, puisque le script Apps Script lit cette boîte. Cette adresse n'est pas écrite dans ce dépôt public : elle
se règle dans la propriété `ALLOWED_SENDER` du script (l'expéditeur autorisé, en pratique la même adresse quand la
tâche ChatGPT envoie depuis ce compte).

## Mise en service du script

1. Dans le classeur : *Extensions → Apps Script*, remplacer le contenu par `docs/apps-script/ingest-from-gmail.gs`.
2. *Paramètres du projet → Propriétés du script* :

   | Propriété | Valeur |
   |---|---|
   | `INGEST_URL` | `https://ai-use-case-library.vercel.app/api/ingest` |
   | `INGEST_SECRET` | la valeur de `INGEST_SECRET` configurée dans Vercel |
   | `ALLOWED_SENDER` | l'adresse Gmail qui envoie la veille |

3. Sélectionner la fonction `installTrigger` et l'exécuter une fois, puis accepter les autorisations Gmail et
   réseau demandées par Google. Une nouvelle exécution remplace le déclencheur au lieu d'en créer un second.
4. Pour un premier essai sans attendre l'heure suivante, exécuter `processInbox` à la main après l'envoi d'un
   e-mail de test.

## Comportement en cas d'échec

- Succès (HTTP 2xx) : rapport d'ingestion envoyé par e-mail ; le fil reçoit le libellé `aucl-traite` quand tous
  ses messages ont réussi.
- Erreur temporaire (429, 5xx, réseau) : rien n'est marqué et le message est retenté chaque heure. Une alerte
  part au premier échec ; après 24 tentatives le fil passe en `aucl-erreur`.
- Erreur définitive (pas de JSON lisible, 400, 401, 403, 413, 422) : libellé `aucl-erreur` et e-mail avec la
  réponse de l'API. Après correction (secret, JSON), retirer ce libellé du fil relance le traitement.

L'API est idempotente : une nouvelle tentative ne crée pas de doublon, et une fiche déjà présente revient en
« inchangée ».
