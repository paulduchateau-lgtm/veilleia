/**
 * AI Use Case Library — relève des JSON de veille reçus par Gmail et les poste à /api/ingest.
 *
 * Propriétés du script requises (Paramètres du projet → Propriétés du script) :
 *   INGEST_URL      https://<site>/api/ingest
 *   INGEST_SECRET   même valeur que INGEST_SECRET dans Vercel
 *   ALLOWED_SENDER  adresse Gmail qui envoie la veille (seuls ses messages sont lus)
 *
 * Objet attendu des e-mails : contient "[AUCL-INGEST]". Le JSON est en pièce jointe .json ou dans le corps
 * (bloc ```json ou objet JSON brut).
 *
 * Traitement message par message :
 *   - succès (HTTP 2xx)                      → message mémorisé comme traité, rapport envoyé ;
 *   - erreur temporaire (429, 5xx, réseau)   → rien n'est marqué, nouvelle tentative à l'exécution suivante
 *                                              (une alerte au premier échec, abandon après MAX_ATTEMPTS) ;
 *   - erreur définitive (JSON absent ou illisible, 400, 401, 403, 413, 422)
 *                                            → libellé aucl-erreur et rapport ; retirer ce libellé
 *                                              (après correction, ex. secret) relance le traitement.
 * Le libellé aucl-traite n'est posé sur un fil que lorsque tous ses messages JSON ont réussi.
 * L'API étant idempotente, une nouvelle tentative ne crée jamais de doublon.
 */
const SUBJECT_TAG = "[AUCL-INGEST]";
const DONE_LABEL = "aucl-traite";
const ERROR_LABEL = "aucl-erreur";
const MAX_ATTEMPTS = 24; // une tentative par heure : abandon après environ une journée
const KEEP_DAYS = 30; // durée de conservation des identifiants de messages traités

function installTrigger() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === "processInbox")
    .forEach((t) => ScriptApp.deleteTrigger(t)); // évite les déclencheurs en double
  ScriptApp.newTrigger("processInbox").timeBased().everyHours(1).create();
}

function processInbox() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty("INGEST_URL");
  const secret = props.getProperty("INGEST_SECRET");
  const sender = props.getProperty("ALLOWED_SENDER");
  if (!url || !secret || !sender) throw new Error("Propriétés INGEST_URL, INGEST_SECRET, ALLOWED_SENDER requises");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return; // une exécution précédente est encore en cours

  try {
    const done = getLabel(DONE_LABEL);
    const failed = getLabel(ERROR_LABEL);
    const state = loadState(props);
    const threads = GmailApp.search(
      `subject:"${SUBJECT_TAG}" from:${sender} -label:${DONE_LABEL} -label:${ERROR_LABEL} newer_than:14d`,
    );

    threads.forEach((thread) => {
      let allOk = true;
      let permanent = false;
      thread.getMessages().forEach((msg) => {
        const id = msg.getId();
        if (state.done[id]) return;
        const outcome = handleMessage(msg, url, secret);
        if (outcome.status === "ok") {
          state.done[id] = Date.now();
          delete state.attempts[id];
          notify(sender, `Rapport d'ingestion (${outcome.code})`, outcome.text);
        } else if (outcome.status === "permanent") {
          permanent = true;
          allOk = false;
          delete state.attempts[id];
          notify(sender, `Échec d'ingestion, non relancé (${outcome.code})`, outcome.text +
            `\n\nCorriger la cause puis retirer le libellé « ${ERROR_LABEL} » du fil pour relancer.`);
        } else {
          allOk = false;
          const n = (state.attempts[id] || 0) + 1;
          state.attempts[id] = n;
          if (n === 1) notify(sender, `Échec temporaire d'ingestion (${outcome.code}), nouvelle tentative chaque heure`, outcome.text);
          if (n >= MAX_ATTEMPTS) {
            permanent = true;
            delete state.attempts[id];
            notify(sender, `Ingestion abandonnée après ${n} tentatives (${outcome.code})`, outcome.text +
              `\n\nRetirer le libellé « ${ERROR_LABEL} » du fil pour relancer.`);
          }
        }
      });
      if (allOk) thread.addLabel(done);
      else if (permanent) thread.addLabel(failed);
      // sinon : aucun libellé, le fil sera repris à l'exécution suivante
    });

    saveState(props, state);
  } finally {
    lock.releaseLock();
  }
}

/** Retourne { status: "ok" | "retry" | "permanent", code, text }. */
function handleMessage(msg, url, secret) {
  const json = extractJson(msg);
  if (!json) {
    return { status: "permanent", code: "json", text: `Aucun JSON lisible dans le message « ${msg.getSubject()} ».` };
  }
  let res;
  try {
    res = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + secret },
      payload: json,
      muteHttpExceptions: true,
    });
  } catch (e) {
    return { status: "retry", code: "réseau", text: String(e) };
  }
  const code = res.getResponseCode();
  const text = res.getContentText().slice(0, 20000);
  if (code >= 200 && code < 300) return { status: "ok", code, text };
  if (code === 429 || code >= 500) return { status: "retry", code, text };
  return { status: "permanent", code, text };
}

function extractJson(msg) {
  const att = msg.getAttachments().find((a) => a.getName().toLowerCase().endsWith(".json"));
  if (att) return validJson(att.getDataAsString("UTF-8"));
  const body = msg.getPlainBody();
  const fenced = body.match(/```json\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : body.slice(body.indexOf("{"), body.lastIndexOf("}") + 1);
  return validJson(candidate);
}

function validJson(text) {
  try {
    JSON.parse(text);
    return text;
  } catch (e) {
    return null;
  }
}

function getLabel(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function notify(to, subject, body) {
  // L'objet ne contient pas SUBJECT_TAG : le rapport n'est jamais relu comme une veille.
  GmailApp.sendEmail(to, `AI Use Case Library · ${subject}`, body);
}

function loadState(props) {
  const raw = props.getProperty("STATE");
  const state = raw ? JSON.parse(raw) : { done: {}, attempts: {} };
  const limit = Date.now() - KEEP_DAYS * 24 * 3600 * 1000;
  Object.keys(state.done).forEach((id) => {
    if (state.done[id] < limit) delete state.done[id];
  });
  return state;
}

function saveState(props, state) {
  props.setProperty("STATE", JSON.stringify(state));
}
