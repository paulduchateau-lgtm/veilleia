import { canonicalText, EMBEDDING_MODEL } from "../canonical";
import type { SearchDoc, SearchIndexPayload } from "../search/types";
import { labelOf } from "../taxonomy";
import { contentHash } from "./build";
import type { PublicCatalog } from "./catalog";

export function toSearchIndex(c: PublicCatalog): SearchIndexPayload {
  const docs: SearchDoc[] = c.useCases.map((uc) => {
    const canonical = canonicalText(uc, c.tax);
    const hash = contentHash(canonical);
    const stored = c.embeddings[uc.id];
    return {
      id: uc.id,
      slug: uc.slug,
      title: uc.title,
      company: uc.company,
      country: uc.country,
      short_description: uc.short_description,
      business_problem: uc.business_problem,
      solution: uc.solution,
      ai_role: uc.ai_role,
      industry: uc.industry,
      industry_label: labelOf(c.tax, "industry", uc.industry),
      business_function: uc.business_function,
      function_label: labelOf(c.tax, "business_function", uc.business_function),
      business_process: uc.business_process,
      process_label: labelOf(c.tax, "business_process", uc.business_process),
      ai_technologies: uc.ai_technologies,
      technology_labels: uc.ai_technologies.map((t) => labelOf(c.tax, "ai_technology", t) ?? t),
      vendors: uc.vendors,
      tags: uc.tags,
      company_size: uc.company_size,
      maturity: uc.maturity,
      complexity: uc.complexity,
      evidence_level: uc.evidence_level,
      commercial_potential: uc.commercial_potential,
      primary_kpi_label: uc.primary_kpi_label,
      primary_kpi_value: uc.primary_kpi_value,
      primary_kpi_type: uc.primary_kpi_type,
      primary_kpi_claim: uc.primary_kpi_claim,
      published_at: uc.published_at,
      last_verified_at: uc.last_verified_at,
      synthetic: uc.reference_type === "synthetic",
      canonical,
      hash,
      vector: stored && stored.hash === hash && stored.model === EMBEDDING_MODEL ? stored.vector : null,
    };
  });
  return { version: 1, model: EMBEDDING_MODEL, generatedAt: c.meta.syncedAt, docs };
}

export function toCardDocs(c: PublicCatalog): import("../search/types").CardDoc[] {
  return toSearchIndex(c).docs.map((d) => {
    const rest: Partial<SearchDoc> = { ...d };
    for (const k of ["canonical", "vector", "hash", "solution", "ai_role", "vendors"] as const) delete rest[k];
    return rest as import("../search/types").CardDoc;
  });
}
