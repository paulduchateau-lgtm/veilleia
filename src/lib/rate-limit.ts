/**
 * Limitation de débit en mémoire (fenêtre glissante), par instance serverless.
 * Suffisant pour un usage interne à faible trafic ; pour une limite globale, utiliser
 * le pare-feu Vercel (règles de rate limiting) — voir docs/securite.md.
 */
const buckets = new Map<string, number[]>();

export function rateLimit(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  const arr = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    buckets.set(key, arr);
    return false;
  }
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 5000) buckets.clear();
  return true;
}
