import { decodeVector, dot } from "../canonical";
import type { UseCase } from "../schema";
import type { PublicCatalog } from "./catalog";
import { planEmbeddings } from "./build";

/**
 * Cas similaires : proximité sémantique (embeddings précalculés à jour) complétée par les liens
 * éditoriaux (related_use_cases) puis par le partage de processus / fonction.
 */
export function similarUseCases(uc: UseCase, c: PublicCatalog, n = 4): { uc: UseCase; why: string }[] {
  const fresh = new Set(planEmbeddings({ ...c, useCases: c.useCases }, c.tax).upToDate);
  const out: { uc: UseCase; why: string; score: number }[] = [];
  const self = fresh.has(uc.id) ? decodeVector(c.embeddings[uc.id].vector) : null;

  for (const o of c.useCases) {
    if (o.id === uc.id) continue;
    let score = 0;
    const why: string[] = [];
    if (uc.related_use_cases.includes(o.id) || o.related_use_cases.includes(uc.id)) {
      score += 1;
      why.push("Lien éditorial");
    }
    if (self && fresh.has(o.id)) {
      const s = dot(self, decodeVector(c.embeddings[o.id].vector));
      score += Math.max(0, (s - 0.75) * 4);
      if (s > 0.86) why.push("Proximité sémantique");
    }
    if (o.business_process && o.business_process === uc.business_process) {
      score += 0.25;
      why.push("Même processus");
    }
    if (o.business_function && o.business_function === uc.business_function) score += 0.1;
    out.push({ uc: o, why: why[0] ?? "Même fonction", score });
  }
  return out
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .map(({ uc, why }) => ({ uc, why }));
}
