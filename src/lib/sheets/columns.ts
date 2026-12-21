/**
 * Structure du classeur Google Sheets : noms d'onglets et colonnes techniques (ordre de création).
 * La lecture se fait par nom de colonne : réordonner les colonnes dans le Sheet ne casse rien.
 */
export const TABS = {
  useCases: "Use_cases",
  sources: "Sources",
  demos: "Demonstrateurs",
  taxonomy: "Taxonomie",
  editions: "Editions",
  embeddings: "_embeddings",
  instructions: "Instructions",
} as const;

export const USE_CASE_COLUMNS = [
  "id",
  "slug",
  "status",
  "title",
  "short_description",
  "company",
  "country",
  "company_size",
  "employee_count",
  "industry",
  "business_function",
  "business_process",
  "business_problem",
  "previous_process",
  "solution",
  "ai_role",
  "ai_technologies",
  "vendors",
  "data_requirements",
  "data_quality_requirements",
  "integration_requirements",
  "maturity",
  "deployment_scope",
  "deployment_date",
  "complexity",
  "risks",
  "success_factors",
  "primary_kpi_label",
  "primary_kpi_value",
  "primary_kpi_type",
  "primary_kpi_claim",
  "baseline",
  "measurement_period",
  "measurement_scope",
  "documented_benefits",
  "documented_costs",
  "documented_roi",
  "evidence_level",
  "evidence_limitations",
  "demo_potential",
  "commercial_potential",
  "qualification_questions",
  "consulting_opportunities",
  "related_use_cases",
  "tags",
  "reference_type",
  "edition_id",
  "published_at",
  "updated_at",
  "last_verified_at",
] as const;

export const SOURCE_COLUMNS = [
  "id",
  "use_case_id",
  "source_title",
  "source_url",
  "publisher",
  "publication_date",
  "source_type",
  "evidence_level",
  "supported_claims",
  "verification_date",
  "notes",
] as const;

export const DEMO_COLUMNS = [
  "id",
  "use_case_id",
  "title",
  "objective",
  "demo_scenario",
  "synthetic_data_requirements",
  "technical_stack",
  "estimated_effort_min_days",
  "estimated_effort_max_days",
  "reusable_components",
  "demo_url",
  "repository_url",
  "status",
  "limitations",
] as const;

export const TAXONOMY_COLUMNS = [
  "category",
  "value",
  "label",
  "parent_value",
  "description",
  "sort_order",
  "active",
] as const;

export const EDITION_COLUMNS = [
  "id",
  "edition_date",
  "title",
  "executive_summary",
  "market_signals",
  "commercial_recommendations",
  "demo_priorities",
  "use_case_ids",
  "research_period_start",
  "research_period_end",
  "limitations",
  "status",
] as const;

export const EMBEDDING_COLUMNS = ["id", "hash", "model", "vector", "updated_at"] as const;

/** Colonnes contenant des listes : séparateur `;` (listes courtes) ou retour à la ligne (phrases). */
export const SEMICOLON_LIST_FIELDS = new Set([
  "ai_technologies",
  "vendors",
  "related_use_cases",
  "tags",
  "technical_stack",
  "reusable_components",
  "use_case_ids",
]);
export const NEWLINE_LIST_FIELDS = new Set([
  "risks",
  "success_factors",
  "documented_benefits",
  "qualification_questions",
  "consulting_opportunities",
  "market_signals",
  "commercial_recommendations",
  "demo_priorities",
]);

/** Convertit une ligne brute en objet indexé par en-tête. Normalise les dates JJ/MM/AAAA en ISO. */
export function rowsToObjects(rows: string[][]): { row: number; data: Record<string, string> }[] {
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim());
  const out: { row: number; data: Record<string, string> }[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || r.every((c) => !c || !String(c).trim())) continue;
    const data: Record<string, string> = {};
    header.forEach((h, j) => {
      if (!h) return;
      data[h] = normalizeCell(h, r[j] ?? "");
    });
    out.push({ row: i + 1, data });
  }
  return out;
}

function normalizeCell(column: string, value: string): string {
  const v = String(value).trim();
  if (/(_date|_at|_start|_end)$/.test(column) || column === "edition_date") {
    const fr = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (fr) return `${fr[3]}-${fr[2].padStart(2, "0")}-${fr[1].padStart(2, "0")}`;
  }
  return v;
}

/** Sérialise un objet validé en ligne de Sheet, dans l'ordre des colonnes du Sheet. */
export function objectToRow(header: readonly string[], obj: Record<string, unknown>): (string | number | null)[] {
  return header.map((h) => {
    const v = obj[h];
    if (v === null || v === undefined) return "";
    if (Array.isArray(v)) return v.join(SEMICOLON_LIST_FIELDS.has(h) ? "; " : "\n");
    if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
    if (typeof v === "number") return v;
    return String(v);
  });
}
