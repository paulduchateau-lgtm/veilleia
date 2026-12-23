/**
 * AI Use Case Library : relève des JSON de veille reçus par Gmail et envoi à /api/ingest.
 *
 * À coller dans le classeur (Extensions → Apps Script), avec le compte Google qui possède le classeur et qui
 * reçoit la veille.
 *
 * Propriétés du script (Paramètres du projet → Propriétés du script) :
 *   INGEST_URL      https://<site>/api/ingest
 *   INGEST_SECRET   même valeur que INGEST_SECRET dans Vercel (jamais dans le code ni dans GitHub)
 *   ALLOWED_SENDER  adresse qui envoie la veille
 *   SYNC_SECRET     même valeur que dans Vercel : active le contrôle du site (facultatif, recommandé)
 *   MAX_SILENCE_DAYS  jours sans veille avant alerte (facultatif, 8 par défaut, 14 au plus)
 *
 * Fonctions à exécuter à la main :
 *   checkSetup()     contrôle compte, propriétaire du classeur, propriétés et déclencheurs (aucun envoi)
 *   installTrigger() installe la relève horaire ; supprime d'abord tout déclencheur existant de processInbox
 *   processInbox()   relève et surveillance immédiates (sinon chaque heure)
 *
 * Objet attendu : commence par "[AUCL-INGEST]" (ex. "[AUCL-INGEST] ED-2026-52"). JSON en pièce jointe .json
 * ou dans le corps (bloc ```json ou objet brut).
 *
 * Contrôle de l'expéditeur, message par message :
 *   - l'adresse du champ From doit être ALLOWED_SENDER ;
 *   - si ALLOWED_SENDER est le compte qui exécute le script, le message doit avoir été envoyé par ce compte
 *     (libellé Envoyés) : un message falsifié reçu de l'extérieur ne l'a jamais ;
 *   - sinon, l'en-tête Authentication-Results doit indiquer dmarc=pass pour le domaine de l'expéditeur.
 *   Un message refusé n'est jamais transmis à l'API : le fil passe en aucl-erreur et une alerte est envoyée.
 *
 * Issue de chaque envoi à l'API :
 *   - succès (HTTP 2xx) : message mémorisé comme traité, rapport envoyé ;
 *   - erreur temporaire (429, 5xx, réseau) : rien n'est marqué, nouvelle tentative à l'exécution suivante,
 *     alerte au premier échec, abandon après MAX_ATTEMPTS (fil en aucl-erreur) ;
 *   - erreur définitive (JSON illisible, 400, 401, 403, 413, 422) : fil en aucl-erreur et rapport.
 * Le libellé aucl-traite n'est posé que lorsque tous les messages JSON du fil ont réussi. Retirer aucl-erreur
 * d'un fil relance son traitement. L'API est idempotente : une nouvelle tentative ne crée pas de doublon.
 *
 * Surveillance, à la fin de chaque relève (un échec de la surveillance n'affecte jamais l'ingestion) :
 *   1. la veille arrive-t-elle toujours ? alerte après MAX_SILENCE_DAYS jours, spams compris ;
 *   2. chaque fiche publiée est-elle réellement en ligne ? catalogue et pages ouvertes via /api/pipeline ;
 *   3. en cas d'écart entre le classeur et le site : synchronisation, nouveau contrôle, puis alerte s'il persiste.
 * Une alerte part quand la situation change, puis tous les REMINDER_DAYS jours tant qu'elle dure.
 */
const SUBJECT_TAG = "[AUCL-INGEST]";
const DONE_LABEL = "aucl-traite";
const ERROR_LABEL = "aucl-erreur";
const MAX_ATTEMPTS = 24; // une tentative par heure : abandon après environ une journée
const KEEP_DAYS = 30; // durée de conservation des identifiants de messages traités
const REMINDER_DAYS = 3;
const DAY_MS = 24 * 3600 * 1000;
const HANDLER = "processInbox";

// ---------------------------------------------------------------------------------------------------------
// Installation et contrôle
// ---------------------------------------------------------------------------------------------------------

function installTrigger() {
  const removed = ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === HANDLER);
  removed.forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger(HANDLER).timeBased().everyHours(1).create();
  console.log(`Déclencheur horaire installé (${removed.length} ancien(s) supprimé(s)).`);
}

function checkSetup() {
  const props = PropertiesService.getScriptProperties();
  const me = currentUser();
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  const owner = sheet && sheet.getOwner() ? sheet.getOwner().getEmail().toLowerCase() : "(inconnu)";
  const sender = (props.getProperty("ALLOWED_SENDER") || "").trim().toLowerCase();
  const triggers = ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === HANDLER);
  const lines = [
    `Compte qui exécute le script : ${me || "(inconnu)"}`,
    `Classeur lié : ${sheet ? sheet.getName() + " · " + sheet.getId() : "AUCUN (script non lié à un classeur)"}`,
    `Propriétaire du classeur : ${owner}`,
    `INGEST_URL : ${props.getProperty("INGEST_URL") || "MANQUANTE"}`,
    `INGEST_SECRET : ${props.getProperty("INGEST_SECRET") ? "présent (" + props.getProperty("INGEST_SECRET").length + " caractères)" : "MANQUANT"}`,
    `ALLOWED_SENDER : ${sender || "MANQUANTE"}`,
    `Contrôle du site : ${props.getProperty("SYNC_SECRET") ? describeSiteCheck() : "INACTIF (SYNC_SECRET manquant)"}`,
    `Alerte sans veille : après ${maxSilenceDays(props)} jours`,
    `Déclencheurs ${HANDLER} : ${triggers.length}`,
  ];
  const problems = [];
  if (!sheet) problems.push("le script doit être créé depuis le classeur (Extensions → Apps Script)");
  if (me && owner !== "(inconnu)" && me !== owner) problems.push("le script ne tourne pas avec le compte propriétaire du classeur");
  if (sender && me && sender !== me) problems.push("ALLOWED_SENDER diffère du compte : la vérification se fera par DMARC");
  if (!props.getProperty("INGEST_URL") || !props.getProperty("INGEST_SECRET") || !sender) problems.push("propriétés manquantes");
  if (triggers.length !== 1) problems.push(`${triggers.length} déclencheur(s) au lieu d'un : exécuter installTrigger`);
  lines.push(problems.length ? "À corriger : " + problems.join(" ; ") : "Configuration correcte.");
  console.log(lines.join("\n"));
  return lines.join("\n");
}

// ---------------------------------------------------------------------------------------------------------
// Relève
// ---------------------------------------------------------------------------------------------------------

function processInbox() {
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty("INGEST_URL");
  const secret = props.getProperty("INGEST_SECRET");
  const sender = (props.getProperty("ALLOWED_SENDER") || "").trim().toLowerCase();
  if (!url || !secret || !sender) throw new Error("Propriétés INGEST_URL, INGEST_SECRET, ALLOWED_SENDER requises");

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return; // une exécution précédente est encore en cours

  try {
    const done = getLabel(DONE_LABEL);
    const failed = getLabel(ERROR_LABEL);
    const state = loadState(props);
    const me = currentUser();
    const selfSent = sender === me;
    const sentIds = selfSent ? sentMessageIds() : null;
    const threads = GmailApp.search(
      `subject:"${SUBJECT_TAG}" from:${sender} -label:${DONE_LABEL} -label:${ERROR_LABEL} newer_than:14d`,
    );

    const published = [];
    threads.forEach((thread) => {
      let allOk = true;
      let permanent = false;
      thread.getMessages().forEach((msg) => {
        const id = msg.getId();
        if (state.done[id]) return;
        if (msg.getSubject().indexOf(SUBJECT_TAG) === -1) return; // réponse ou message hors veille dans le fil

        const refusal = senderRefusal(msg, sender, selfSent, sentIds);
        if (refusal) {
          allOk = false;
          permanent = true;
          notify(sender, "Message refusé : expéditeur non vérifié", [
            `Objet : ${msg.getSubject()}`,
            `Reçu le : ${formatDate(msg.getDate())}`,
            `Expéditeur affiché : ${msg.getFrom()}`,
            `Motif : ${refusal}`,
            "",
            "Le message n'a pas été transmis à l'API.",
          ].join("\n"));
          return;
        }

        const outcome = handleMessage(msg, url, secret);
        if (outcome.status === "ok") {
          state.done[id] = Date.now();
          delete state.attempts[id];
          published.push(...outcome.published);
          notify(sender, outcome.title, outcome.text);
        } else if (outcome.status === "permanent") {
          allOk = false;
          permanent = true;
          delete state.attempts[id];
          notify(sender, outcome.title, outcome.text + `\n\nCorriger la cause puis retirer le libellé « ${ERROR_LABEL} » du fil pour relancer.`);
        } else {
          allOk = false;
          const n = (state.attempts[id] || 0) + 1;
          state.attempts[id] = n;
          if (n === 1) notify(sender, outcome.title + " : nouvelle tentative chaque heure", outcome.text);
          if (n >= MAX_ATTEMPTS) {
            permanent = true;
            delete state.attempts[id];
            notify(sender, `Ingestion abandonnée après ${n} tentatives`, outcome.text + `\n\nRetirer le libellé « ${ERROR_LABEL} » du fil pour relancer.`);
          }
        }
      });
      if (allOk) thread.addLabel(done);
      else if (permanent) thread.addLabel(failed);
      // sinon : aucun libellé, le fil est repris à l'exécution suivante
    });

    saveState(props, state);
    try {
      monitor(props, sender, published, (msg) => !senderRefusal(msg, sender, selfSent, sentIds));
    } catch (e) {
      console.error(`Surveillance interrompue : ${e}`);
    }
  } finally {
    lock.releaseLock();
  }
}

/** Raison du refus, ou null si l'expéditeur est vérifié. */
function senderRefusal(msg, sender, selfSent, sentIds) {
  const from = extractAddress(msg.getFrom());
  if (from !== sender) return `adresse ${from || "(vide)"} différente de ALLOWED_SENDER`;
  if (selfSent) {
    return sentIds[msg.getId()] ? null : "le message n'a pas été envoyé par ce compte (absent des messages envoyés)";
  }
  const auth = (msg.getHeader("Authentication-Results") || "").toLowerCase();
  const domain = sender.split("@")[1];
  if (auth.indexOf("dmarc=pass") === -1) return "authentification DMARC absente ou en échec";
  if (auth.indexOf("header.from=" + domain) === -1) return `DMARC valide pour un autre domaine que ${domain}`;
  return null;
}

function sentMessageIds() {
  const ids = {};
  GmailApp.search(`in:sent subject:"${SUBJECT_TAG}" newer_than:14d`).forEach((t) =>
    t.getMessages().forEach((m) => {
      ids[m.getId()] = true;
    }),
  );
  return ids;
}

/** Retourne { status: "ok" | "retry" | "permanent", title, text } et, si ok, les fiches à retrouver en ligne. */
function handleMessage(msg, url, secret) {
  const header = [`Message : ${msg.getSubject()}`, `Reçu le : ${formatDate(msg.getDate())}`];
  const json = extractJson(msg);
  if (!json) {
    return { status: "permanent", title: "Échec d'ingestion : aucun JSON lisible", text: header.concat(["", "Ni pièce jointe .json ni JSON valide dans le corps du message."]).join("\n") };
  }
  const editionInSubject = (msg.getSubject().match(/ED-\d{4}-\d{2}/) || [])[0] || null;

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
    return { status: "retry", title: "Échec temporaire d'ingestion (réseau)", text: header.concat(["", String(e)]).join("\n") };
  }

  const code = res.getResponseCode();
  let body = null;
  try {
    body = JSON.parse(res.getContentText());
  } catch (e) {
    body = null;
  }

  if (code >= 200 && code < 300 && body && body.mode) {
    const report = formatReport(body, editionInSubject);
    const published = body.mode === "applied" ? body.inserted.filter((u) => u.status === "published").map((u) => u.id) : [];
    return { status: "ok", title: report.title, text: header.concat(["", report.text]).join("\n"), published };
  }
  const detail = formatError(code, body, res.getContentText());
  if (code === 429 || code >= 500) {
    return { status: "retry", title: `Échec temporaire d'ingestion (HTTP ${code})`, text: header.concat(["", detail]).join("\n") };
  }
  return { status: "permanent", title: `Échec d'ingestion (HTTP ${code})`, text: header.concat(["", detail]).join("\n") };
}

// ---------------------------------------------------------------------------------------------------------
// Surveillance
// ---------------------------------------------------------------------------------------------------------

function monitor(props, sender, published, isTrusted) {
  const raw = props.getProperty("MONITOR");
  const state = Object.assign({ waiting: [], failures: 0, alert: "", alertAt: 0 }, raw ? JSON.parse(raw) : {});
  state.waiting = [...new Set(state.waiting.concat(published))].slice(-300); // une propriété est limitée à 9 Ko
  props.setProperty("MONITOR", JSON.stringify(state)); // les fiches attendues survivent à une interruption

  const problems = [];
  const silence = checkSilence(props, sender, isTrusted);
  if (silence) problems.push(silence);

  if (props.getProperty("SYNC_SECRET")) {
    const site = checkSite(state.waiting);
    state.failures = site.unavailable ? state.failures + 1 : 0;
    // Une seule heure d'indisponibilité ne justifie pas une alerte.
    if (site.unavailable && state.failures >= 2) problems.push(site.unavailable);
    problems.push(...site.problems);
    if (site.online.length) {
      notify(sender, `${site.online.length} fiche(s) vérifiée(s) en ligne`, site.online.map((u) => `  - ${u.title}\n    ${u.url}`).join("\n"));
    }
    state.waiting = site.waiting;
    if (site.unavailable && state.failures < 2) {
      // État du site inconnu : on ne conclut ni à une panne, ni à un retour à la normale.
      props.setProperty("MONITOR", JSON.stringify(state));
      return;
    }
  }

  const digest = problems.length
    ? Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, problems.slice().sort().join("\n"), Utilities.Charset.UTF_8))
    : "";
  const due = digest && Date.now() - state.alertAt >= REMINDER_DAYS * DAY_MS;
  if (digest !== state.alert || due) {
    if (digest) {
      const shown = problems.slice(0, 30).map((p) => `  - ${p}`);
      if (problems.length > 30) shown.push(`  - et ${problems.length - 30} autre(s)`);
      notify(sender, `Surveillance : ${problems.length} problème(s)`, shown.concat(["", `Détail : ${siteBase()}/admin`]).join("\n"));
    } else notify(sender, "Surveillance : retour à la normale", "La veille arrive et le site correspond au classeur.");
    state.alert = digest;
    state.alertAt = Date.now();
  }
  props.setProperty("MONITOR", JSON.stringify(state));
}

/** 14 jours au plus : au-delà, les messages sortent de la recherche. */
function maxSilenceDays(props) {
  return Math.min(Number(props.getProperty("MAX_SILENCE_DAYS")) || 8, 14);
}

/** Message d'alerte si aucun message de veille vérifié n'est arrivé récemment, sinon null. */
function checkSilence(props, sender, isTrusted) {
  const days = maxSilenceDays(props);
  let last = 0;
  GmailApp.search(`subject:"${SUBJECT_TAG}" from:${sender} newer_than:14d`).forEach((t) =>
    t.getMessages().forEach((m) => {
      if (m.getSubject().indexOf(SUBJECT_TAG) !== -1 && isTrusted(m)) last = Math.max(last, m.getDate().getTime());
    }),
  );
  if (last && Date.now() - last <= days * DAY_MS) return null;
  const spam = GmailApp.search(`in:spam subject:"${SUBJECT_TAG}" newer_than:14d`).length;
  return (
    `La veille n'arrive plus : ${last ? `dernier message le ${formatDate(new Date(last))}` : "aucun message depuis au moins 14 jours"}. ` +
    (spam ? "Un message correspondant se trouve dans les spams." : "Vérifier la tâche planifiée ChatGPT.")
  );
}

/** Compare le classeur au site ; synchronise puis recontrôle en cas d'écart. */
function checkSite(waiting) {
  const path = `/api/pipeline?ids=${encodeURIComponent(waiting.slice(0, 100).join(","))}`;
  const result = { unavailable: null, problems: [], online: [], waiting };
  let res = callSite("get", path);
  if (res.code === 200 && res.body.issues.some((i) => i.fix === "sync")) {
    const sync = callSite("post", "/api/sync");
    if (sync.code !== 200) result.problems.push(`Synchronisation non effectuée. ${siteError(sync)}`);
    Utilities.sleep(5000);
    res = callSite("get", path);
  }
  if (res.code !== 200) {
    result.unavailable = `Contrôle du site impossible. ${siteError(res)}`;
    return result;
  }
  res.body.issues.forEach((i) => result.problems.push(i.message));
  const items = {};
  res.body.items.forEach((i) => {
    items[i.id] = i;
  });
  result.waiting = waiting.filter((id) => {
    const item = items[id];
    if (!item || item.stage === "archived") return false; // supprimée ou retirée depuis
    if (item.stage !== "online" || !item.page_checked) return true;
    result.online.push(item);
    return false;
  });
  return result;
}

function callSite(method, path) {
  const secret = PropertiesService.getScriptProperties().getProperty("SYNC_SECRET");
  try {
    const res = UrlFetchApp.fetch(siteBase() + path, {
      method,
      headers: { Authorization: "Bearer " + secret },
      muteHttpExceptions: true,
      followRedirects: false,
    });
    const code = res.getResponseCode();
    const text = res.getContentText();
    return validJson(text) ? { code, body: JSON.parse(text) } : { code: code === 200 ? 0 : code, body: {} };
  } catch (e) {
    return { code: 0, body: {} };
  }
}

function siteError(res) {
  if (res.code === 401) return "Secret refusé : SYNC_SECRET du script différent de celui de Vercel.";
  if (!res.code) return "Le site ne répond pas correctement.";
  return `HTTP ${res.code} : ${res.body.reason || res.body.message || res.body.error || "erreur"}`;
}

function describeSiteCheck() {
  const res = callSite("get", "/api/pipeline");
  return res.code === 200 ? `actif, ${res.body.counts.served} fiche(s) en ligne, ${res.body.issues.length} écart(s)` : `EN ÉCHEC. ${siteError(res)}`;
}

// ---------------------------------------------------------------------------------------------------------
// Rapport
// ---------------------------------------------------------------------------------------------------------

function formatReport(r, editionInSubject) {
  const site = siteBase();
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  const lines = [];
  const modes = { applied: "écrit dans Google Sheets", dry_run: "SIMULATION, rien n'a été écrit", dry_run_no_sheets: "SIMULATION, Google Sheets non configuré" };
  lines.push(`Mode : ${modes[r.mode] || r.mode}`);
  if (r.edition) {
    const actions = { inserted: "créée", updated: "mise à jour", unchanged: "inchangée", locked: "déjà publiée, non modifiée" };
    lines.push(`Édition : ${r.edition.id} (${actions[r.edition.action] || r.edition.action}, statut draft)`);
    if (editionInSubject && editionInSubject !== r.edition.id) lines.push(`ATTENTION : l'objet annonce ${editionInSubject}, le JSON contient ${r.edition.id}.`);
  }
  lines.push(
    `Fiches : ${r.inserted.length} créée(s) · ${r.updated.length} mise(s) à jour · ${r.unchanged.length} inchangée(s) · ${r.rejected.length} rejetée(s)`,
    `Sources ajoutées : ${r.sources_inserted} · Démonstrateurs ajoutés : ${r.demos_inserted}`,
  );
  if (r.inserted.length) {
    lines.push("", "Nouvelles fiches :");
    r.inserted.forEach((u) =>
      lines.push(
        `  - ${u.id} · ${u.title}`,
        u.status === "published" ? `    publiée : ${site}/use-cases/${u.slug}` : `    ${u.status}, non visible (niveau de preuve D)`,
      ),
    );
  }
  if (r.updated.length) {
    lines.push("", "Fiches à vérifier mises à jour :");
    r.updated.forEach((u) => lines.push(`  - ${u.id} · ${u.title}`));
  }
  if (r.unchanged.length) lines.push("", "Déjà présentes, inchangées : " + r.unchanged.map((u) => u.id).join(", "));
  if (r.rejected.length) {
    lines.push("", "Rejetées :");
    r.rejected.forEach((x) => lines.push(`  - n°${x.index + 1} ${x.title || x.id || ""} : ${x.reasons.join(" ; ")}`));
  }
  if (r.warnings.length) {
    lines.push("", "Avertissements :");
    r.warnings.forEach((w) => lines.push(`  - n°${w.index + 1} ${w.id || ""} : ${w.message}`));
  }
  if (r.mode === "applied" && r.inserted.length + r.updated.length) {
    lines.push(
      "",
      "À faire :",
      `  - Relire les fiches et leurs sources${sheet ? " : " + sheet.getUrl() : ""}`,
      "  - Pour retirer une fiche : status = archived, puis synchroniser",
      "  - Pour afficher la page de l'édition : passer son status à published dans l'onglet Editions, puis synchroniser",
    );
  }
  const status = r.mode === "applied" ? "OK" : "SIMULATION";
  const title = `Rapport d'ingestion ${r.edition ? r.edition.id : ""} : ${status}, ${r.inserted.length} nouvelle(s), ${r.rejected.length} rejet(s)`.replace(/\s+/g, " ");
  return { title, text: lines.join("\n") };
}

function formatError(code, body, raw) {
  if (!body) return `Réponse HTTP ${code} : ${String(raw).slice(0, 2000)}`;
  const known = {
    unauthorized: "secret refusé : INGEST_SECRET du script différent de celui de Vercel",
    invalid_json: "le corps envoyé n'est pas un JSON valide",
    payload_too_large: `JSON trop volumineux (maximum ${body.max_bytes} octets)`,
    rate_limited: "trop d'envois rapprochés",
    validation_failed: "JSON non conforme au schéma d'ingestion",
    ingest_failed: "erreur côté serveur pendant l'écriture",
  };
  const lines = [`Réponse HTTP ${code} : ${known[body.error] || body.error || "erreur"}`];
  if (body.message) lines.push(`Détail : ${body.message}`);
  (body.issues || []).slice(0, 30).forEach((i) => lines.push(`  - ${i.path || "(racine)"} : ${i.message}`));
  return lines.join("\n");
}

// ---------------------------------------------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------------------------------------------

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

function extractAddress(from) {
  const m = String(from || "").match(/<([^>]+)>/);
  return (m ? m[1] : String(from || "")).trim().toLowerCase();
}

function currentUser() {
  return (Session.getEffectiveUser().getEmail() || "").toLowerCase();
}

function siteBase() {
  const url = PropertiesService.getScriptProperties().getProperty("INGEST_URL") || "";
  return url.replace(/\/api\/ingest\/?$/, "");
}

function formatDate(d) {
  return Utilities.formatDate(d, "Europe/Paris", "dd/MM/yyyy HH:mm");
}

function getLabel(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

function notify(to, subject, body) {
  // L'objet ne contient pas SUBJECT_TAG : un rapport n'est jamais relu comme une veille.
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
