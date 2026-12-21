/**
 * Exports des connaissances publiques vers un futur environnement SharePoint (flux unidirectionnel).
 * - JSON structuré et versionné (schema_version), identifiants stables, sources imbriquées.
 * - CSV compatible Microsoft Lists : UTF-8 avec BOM, virgule, guillemets doublés, dates ISO,
 *   première colonne `Title` (colonne obligatoire d'une liste), listes jointes par « ; ».
 */
import type { Source, UseCase } from "./schema";
import type { TaxonomyIndex } from "./taxonomy";
import { labelOf } from "./taxonomy";

export const EXPORT_SCHEMA_VERSION = "1.0";

export function exportJson(useCases: UseCase[], sources: Source[], tax: TaxonomyIndex, siteUrl: string) {
  return {
    schema_version: EXPORT_SCHEMA_VERSION,
    generator: "ai-use-case-library",
    exported_at: new Date().toISOString(),
    scope: "public_knowledge_only",
    count: useCases.length,
    use_cases: useCases.map((u) => ({
      ...u,
      labels: {
        industry: labelOf(tax, "industry", u.industry),
        business_function: labelOf(tax, "business_function", u.business_function),
        business_process: labelOf(tax, "business_process", u.business_process),
        ai_technologies: u.ai_technologies.map((t) => labelOf(tax, "ai_technology", t)),
      },
      permalink: `${siteUrl}/use-cases/${u.slug}`,
      sources: sources.filter((s) => s.use_case_id === u.id),
    })),
  };
}

const CSV_COLUMNS: [string, (u: UseCase, ctx: Ctx) => unknown][] = [
  ["Title", (u) => u.title],
  ["id", (u) => u.id],
  ["slug", (u) => u.slug],
  ["company", (u) => u.company],
  ["country", (u) => u.country],
  ["company_size", (u) => u.company_size],
  ["industry", (u, c) => labelOf(c.tax, "industry", u.industry)],
  ["business_function", (u, c) => labelOf(c.tax, "business_function", u.business_function)],
  ["business_process", (u, c) => labelOf(c.tax, "business_process", u.business_process)],
  ["ai_technologies", (u, c) => u.ai_technologies.map((t) => labelOf(c.tax, "ai_technology", t))],
  ["short_description", (u) => u.short_description],
  ["business_problem", (u) => u.business_problem],
  ["solution", (u) => u.solution],
  ["primary_kpi_label", (u) => u.primary_kpi_label],
  ["primary_kpi_value", (u) => u.primary_kpi_value],
  ["primary_kpi_type", (u) => u.primary_kpi_type],
  ["primary_kpi_claim", (u) => u.primary_kpi_claim],
  ["maturity", (u) => u.maturity],
  ["complexity", (u) => u.complexity],
  ["evidence_level", (u) => u.evidence_level],
  ["evidence_limitations", (u) => u.evidence_limitations],
  ["reference_type", (u) => u.reference_type],
  ["tags", (u) => u.tags],
  ["source_urls", (u, c) => c.sources.filter((s) => s.use_case_id === u.id).map((s) => s.source_url).filter(Boolean)],
  ["source_types", (u, c) => c.sources.filter((s) => s.use_case_id === u.id).map((s) => s.source_type)],
  ["published_at", (u) => u.published_at],
  ["last_verified_at", (u) => u.last_verified_at],
  ["permalink", (u, c) => `${c.siteUrl}/use-cases/${u.slug}`],
];

interface Ctx {
  tax: TaxonomyIndex;
  sources: Source[];
  siteUrl: string;
}

export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = Array.isArray(v) ? v.join("; ") : String(v);
  // Neutralise les formules à l'ouverture dans Excel (injection CSV).
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function exportCsv(useCases: UseCase[], ctx: Ctx): string {
  const lines = [CSV_COLUMNS.map(([h]) => h).join(",")];
  for (const u of useCases) lines.push(CSV_COLUMNS.map(([, f]) => csvCell(f(u, ctx))).join(","));
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function exportSourcesCsv(sources: Source[]): string {
  const cols: (keyof Source)[] = ["source_title", "id", "use_case_id", "source_url", "publisher", "publication_date", "source_type", "evidence_level", "supported_claims", "verification_date"];
  const head = ["Title", ...cols.slice(1)];
  const lines = [head.join(","), ...sources.map((s) => cols.map((c) => csvCell(s[c])).join(","))];
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
