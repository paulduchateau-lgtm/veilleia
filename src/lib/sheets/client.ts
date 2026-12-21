/**
 * Client Google Sheets API v4 minimal, sans SDK : jeton OAuth2 de compte de service (JWT RS256)
 * et appels REST. Exécuté uniquement côté serveur (routes, scripts).
 */
import { createSign } from "node:crypto";
import type { GoogleCredentials } from "../env";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://sheets.googleapis.com/v4/spreadsheets";
const SCOPE = "https://www.googleapis.com/auth/spreadsheets";

const b64url = (b: Buffer | string) =>
  Buffer.from(b).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

let tokenCache: { key: string; token: string; exp: number } | null = null;

async function accessToken(c: GoogleCredentials): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache && tokenCache.key === c.clientEmail && tokenCache.exp - 60 > now) return tokenCache.token;

  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({ iss: c.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const signature = b64url(signer.sign(c.privateKey));

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claims}.${signature}`,
    }),
    // Pas d'option `cache` : un `no-store` explicite rendrait dynamiques les pages pré-rendues (ISR).
    // Sans option, Next 16 ne met pas le fetch en cache ; la fraîcheur est gérée par src/lib/data/catalog.ts.
  });
  if (!res.ok) throw new SheetsError(`Authentification Google refusée (${res.status})`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache = { key: c.clientEmail, token: data.access_token, exp: now + data.expires_in };
  return data.access_token;
}

export class SheetsError extends Error {}

export class SheetsClient {
  constructor(private readonly creds: GoogleCredentials) {}

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await accessToken(this.creds);
    const res = await fetch(`${API}/${this.creds.spreadsheetId}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", ...init.headers },
    });
    if (!res.ok) {
      // On ne relaie pas le corps de la réponse (peut contenir des extraits du classeur).
      throw new SheetsError(`Google Sheets API : ${res.status} ${res.statusText} sur ${path.split("?")[0]}`);
    }
    return (await res.json()) as T;
  }

  async metadata() {
    return this.call<{
      properties: { title: string };
      sheets: { properties: { sheetId: number; title: string; gridProperties: { rowCount: number; columnCount: number } } }[];
    }>("?fields=properties.title,sheets.properties");
  }

  /** Lit plusieurs onglets en une requête. Valeurs formatées (les dates restent des chaînes). */
  async batchGet(tabs: string[]): Promise<Record<string, string[][]>> {
    const qs = new URLSearchParams({ valueRenderOption: "FORMATTED_VALUE", majorDimension: "ROWS" });
    for (const t of tabs) qs.append("ranges", `'${t}'`);
    const data = await this.call<{ valueRanges: { range: string; values?: string[][] }[] }>(
      `/values:batchGet?${qs.toString()}`,
    );
    const out: Record<string, string[][]> = {};
    data.valueRanges.forEach((vr, i) => {
      out[tabs[i]] = (vr.values ?? []).map((row) => row.map((c) => (c == null ? "" : String(c))));
    });
    return out;
  }

  async append(tab: string, rows: (string | number | boolean | null)[][]) {
    if (!rows.length) return;
    const qs = new URLSearchParams({ valueInputOption: "RAW", insertDataOption: "INSERT_ROWS" });
    await this.call(`/values/${encodeURIComponent(`'${tab}'!A1`)}:append?${qs}`, {
      method: "POST",
      body: JSON.stringify({ values: rows.map((r) => r.map((c) => (c == null ? "" : c))) }),
    });
  }

  async updateRanges(data: { range: string; values: (string | number | boolean | null)[][] }[]) {
    if (!data.length) return;
    await this.call(`/values:batchUpdate`, {
      method: "POST",
      body: JSON.stringify({
        valueInputOption: "RAW",
        data: data.map((d) => ({ ...d, values: d.values.map((r) => r.map((c) => (c == null ? "" : c))) })),
      }),
    });
  }

  async batchUpdate(requests: unknown[]) {
    if (!requests.length) return;
    await this.call(`:batchUpdate`, { method: "POST", body: JSON.stringify({ requests }) });
  }
}

/** Convertit un index de colonne (0) en lettre (A). */
export function colLetter(index: number): string {
  let s = "";
  let n = index + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
