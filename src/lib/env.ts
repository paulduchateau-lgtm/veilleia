/**
 * Lecture centralisée des variables d'environnement serveur.
 * Aucune de ces valeurs n'est préfixée NEXT_PUBLIC_ : elles ne peuvent pas atteindre le bundle client.
 */
export interface GoogleCredentials {
  clientEmail: string;
  privateKey: string;
  spreadsheetId: string;
}

function readGoogleCredentials(): GoogleCredentials | null {
  const spreadsheetId = process.env.GOOGLE_SHEETS_ID?.trim();
  if (!spreadsheetId) return null;

  let clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  let privateKey = process.env.GOOGLE_PRIVATE_KEY;

  const json = process.env.GOOGLE_SERVICE_ACCOUNT_JSON_BASE64?.trim();
  if (json) {
    const parsed = JSON.parse(Buffer.from(json, "base64").toString("utf8")) as {
      client_email: string;
      private_key: string;
    };
    clientEmail = parsed.client_email;
    privateKey = parsed.private_key;
  }
  if (!clientEmail || !privateKey) return null;
  return { clientEmail, privateKey: privateKey.replace(/\\n/g, "\n"), spreadsheetId };
}

export const env = {
  get dataSource(): "google_sheets" | "synthetic" {
    const forced = process.env.DATA_SOURCE?.trim();
    if (forced === "synthetic") return "synthetic";
    if (forced === "google_sheets") return "google_sheets";
    return readGoogleCredentials() ? "google_sheets" : "synthetic";
  },
  get google() {
    return readGoogleCredentials();
  },
  /** open : site ouvert ; password : mot de passe partagé (par défaut dès que SITE_PASSWORD est défini). */
  get accessMode(): "open" | "password" {
    const m = process.env.ACCESS_MODE?.trim();
    if (m === "open") return "open";
    if (m === "password") return "password";
    return process.env.SITE_PASSWORD ? "password" : "open";
  },
  get sitePassword() {
    return process.env.SITE_PASSWORD ?? "";
  },
  get sessionSecret() {
    return process.env.SESSION_SECRET || process.env.SITE_PASSWORD || "";
  },
  get ingestSecret() {
    return process.env.INGEST_SECRET ?? "";
  },
  get syncSecret() {
    return process.env.SYNC_SECRET ?? "";
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? "";
  },
  /** Masquer les fiches synthétiques (à activer quand des références réelles vérifiées sont publiées). */
  get hideSynthetic() {
    return process.env.HIDE_SYNTHETIC === "true";
  },
  get siteUrl() {
    return (
      process.env.NEXT_PUBLIC_SITE_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
    ).replace(/\/$/, "");
  },
};
