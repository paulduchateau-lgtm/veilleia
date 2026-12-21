/**
 * Garde-fous du périmètre public (addendum sécurité) : l'application ne doit recevoir que des
 * connaissances publiques. Ces contrôles automatiques précèdent une validation humaine obligatoire
 * (statut `to_review`) ; ils ne la remplacent pas.
 */

/** Marqueurs de documents internes ou confidentiels (FR/EN), recherchés sans accents ni casse. */
const CONFIDENTIAL_MARKERS = [
  "confidentiel",
  "confidential",
  "usage interne",
  "internal use",
  "internal only",
  "diffusion restreinte",
  "restricted",
  "strictement prive",
  "ne pas diffuser",
  "do not distribute",
  "sous nda",
  "under nda",
  "c2 interne",
  "c3 confidentiel",
  "proprietary and confidential",
  "notre client",
  "mission realisee pour",
  "pour le compte de notre client",
  "proposition commerciale",
  "statement of work",
];

/** Domaines non publics : intranets, outils collaboratifs internes, stockage privé. */
const NON_PUBLIC_HOST_PATTERNS = [
  /(^|\.)sharepoint\.com$/i,
  /(^|\.)sharepoint\.[a-z.]+$/i,
  /-my\.sharepoint\./i,
  /(^|\.)onedrive\.(live\.)?com$/i,
  /(^|\.)1drv\.ms$/i,
  /(^|\.)teams\.microsoft\.com$/i,
  /(^|\.)office\.com$/i,
  /(^|\.)atlassian\.net$/i,
  /(^|\.)slack\.com$/i,
  /(^|\.)drive\.google\.com$/i,
  /(^|\.)docs\.google\.com$/i,
  /(^|\.)dropbox\.com$/i,
  /(^|\.)box\.com$/i,
  /(^|\.)notion\.(so|site)$/i,
  /\.(local|internal|intranet|corp|lan|home)$/i,
  /^intranet\./i,
  /^localhost$/i,
  /^(10|127)\.\d+\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/,
  /^\[?::1\]?$/,
];

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}\b/;
const IBAN_RE = /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/;

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function checkPublicUrl(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "URL invalide";
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "Protocole non autorisé";
  if (u.username || u.password) return "URL avec identifiants";
  if (NON_PUBLIC_HOST_PATTERNS.some((re) => re.test(u.hostname))) return `Domaine non public (${u.hostname})`;
  if (/[?&](token|sig|signature|access_token|key|sv|se)=/i.test(u.search)) return "URL signée ou avec jeton";
  return null;
}

/** Contrôle d'un enregistrement : renvoie les motifs de rejet (vide si conforme). */
export function scanRecord(record: Record<string, unknown>, label: string): string[] {
  const issues: string[] = [];
  for (const [field, value] of Object.entries(record)) {
    const texts = Array.isArray(value) ? value.map(String) : typeof value === "string" ? [value] : [];
    for (const t of texts) {
      const f = fold(t);
      const marker = CONFIDENTIAL_MARKERS.find((m) => f.includes(m));
      if (marker) issues.push(`${label}.${field} : mention « ${marker} » (contenu potentiellement interne)`);
      if (EMAIL_RE.test(t)) issues.push(`${label}.${field} : adresse e-mail (donnée personnelle)`);
      if (PHONE_RE.test(t)) issues.push(`${label}.${field} : numéro de téléphone (donnée personnelle)`);
      if (IBAN_RE.test(t)) issues.push(`${label}.${field} : identifiant bancaire`);
    }
    if ((field.endsWith("_url") || field === "source_url") && typeof value === "string" && value) {
      const err = checkPublicUrl(value);
      if (err) issues.push(`${label}.${field} : ${err}`);
    }
  }
  return [...new Set(issues)];
}

/** Normalisation d'URL de source pour le dédoublonnage (sans protocole, www, ancres ni utm). */
export function canonicalUrl(url: string): string {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_|ref$)/i.test(k)) u.searchParams.delete(k);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    const path = u.pathname.replace(/\/+$/, "") || "/";
    const qs = u.searchParams.toString();
    return `${host}${path}${qs ? `?${qs}` : ""}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

const LEGAL_FORMS = /\b(sa|sas|sasu|sarl|se|gmbh|ag|ltd|limited|inc|corp|corporation|plc|spa|srl|bv|nv|llc|group|groupe)\b/g;

export function normalizeCompany(name: string): string {
  return fold(name)
    .replace(/\(fictif\)/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(LEGAL_FORMS, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Similarité lexicale (Jaccard sur trigrammes de mots racinisés), utilisée côté serveur sans modèle IA. */
export function lexicalSimilarity(a: string, b: string): number {
  const grams = (s: string) => {
    const words = fold(s)
      .replace(/[^a-z0-9 ]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3)
      .map((w) => w.slice(0, 6));
    return new Set(words);
  };
  const A = grams(a);
  const B = grams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((x) => B.has(x) && inter++);
  return inter / (A.size + B.size - inter);
}
