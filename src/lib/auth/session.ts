/**
 * Session par mot de passe partagé : cookie signé HMAC-SHA256 (`expiration.signature`).
 * Sans état serveur. Prévu pour être remplacé par un fournisseur OIDC (Microsoft Entra ID via Auth.js)
 * sans changer le reste de l'application : voir isAuthenticated() et docs/securite.md.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "aucl_session";
export const SESSION_TTL_SECONDS = 12 * 3600;

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createSessionValue(secret: string, now = Date.now()): string {
  const exp = String(Math.floor(now / 1000) + SESSION_TTL_SECONDS);
  return `${exp}.${sign(exp, secret)}`;
}

export function verifySessionValue(value: string | undefined, secret: string, now = Date.now()): boolean {
  if (!value || !secret) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  if (Number(exp) * 1000 < now) return false;
  return safeEqual(sig, sign(exp, secret));
}

export function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length || ba.length === 0) return false;
  return timingSafeEqual(ba, bb);
}

/** Vérifie un en-tête `Authorization: Bearer <secret>` en temps constant. */
export function bearerMatches(header: string | null, secret: string): boolean {
  if (!secret || secret.length < 16 || !header?.startsWith("Bearer ")) return false;
  return safeEqual(header.slice(7).trim(), secret);
}
