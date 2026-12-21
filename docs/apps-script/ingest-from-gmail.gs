/**
 * AI Use Case Library — relève des JSON de veille reçus par Gmail et les poste à /api/ingest.
 * Propriétés du script requises : INGEST_URL, INGEST_SECRET, ALLOWED_SENDER (adresse expéditrice autorisée).
 * Objet attendu des e-mails : contient "[AUCL-INGEST]". Le JSON est dans le corps (bloc ```json) ou en pièce jointe .json.
 */
const SUBJECT_TAG = "[AUCL-INGEST]";
const DONE_LABEL = "aucl-traite";

function installTrigger() {
  ScriptApp.newTrigger("processInbox").timeBased().everyHours(1).create();
}

function processInbox() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty("INGEST_URL");
  const secret = props.getProperty("INGEST_SECRET");
  const sender = props.getProperty("ALLOWED_SENDER");
  if (!url || !secret || !sender) throw new Error("Propriétés INGEST_URL, INGEST_SECRET, ALLOWED_SENDER requises");
  const label = GmailApp.getUserLabelByName(DONE_LABEL) || GmailApp.createLabel(DONE_LABEL);
  const threads = GmailApp.search(`subject:"${SUBJECT_TAG}" from:${sender} -label:${DONE_LABEL} newer_than:14d`);

  threads.forEach((thread) => {
    thread.getMessages().forEach((msg) => {
      const json = extractJson(msg);
      if (!json) return;
      const res = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        headers: { Authorization: "Bearer " + secret },
        payload: json,
        muteHttpExceptions: true,
      });
      const report = res.getContentText().slice(0, 20000);
      GmailApp.sendEmail(sender, `Rapport d'ingestion (${res.getResponseCode()})`, report);
    });
    thread.addLabel(label);
  });
}

function extractJson(msg) {
  const att = msg.getAttachments().find((a) => a.getName().toLowerCase().endsWith(".json"));
  if (att) return att.getDataAsString("UTF-8");
  const body = msg.getPlainBody();
  const fenced = body.match(/```json\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : body.slice(body.indexOf("{"), body.lastIndexOf("}") + 1);
  try {
    JSON.parse(candidate);
    return candidate;
  } catch (e) {
    return null;
  }
}
