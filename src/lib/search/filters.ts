/** Filtres de métadonnées (module léger, utilisable dans le thread principal). */
import type { CardDoc, SearchFilters } from "./types";

type Filterable = Pick<
  CardDoc,
  "industry" | "business_function" | "business_process" | "ai_technologies" | "company_size" | "maturity" | "complexity" | "evidence_level"
>;

const FILTER_FIELDS: Record<keyof SearchFilters, (d: Filterable) => (string | null)[]> = {
  industry: (d) => [d.industry],
  business_function: (d) => [d.business_function],
  business_process: (d) => [d.business_process],
  ai_technology: (d) => d.ai_technologies,
  company_size: (d) => [d.company_size],
  maturity: (d) => [d.maturity],
  complexity: (d) => [d.complexity],
  evidence_level: (d) => [d.evidence_level],
};

/** OU à l'intérieur d'une facette, ET entre facettes. */
export function matchesFilters(d: Filterable, f: SearchFilters): boolean {
  for (const key of Object.keys(f) as (keyof SearchFilters)[]) {
    const wanted = f[key];
    if (!wanted?.length) continue;
    const values = FILTER_FIELDS[key](d);
    if (!values.some((v) => v && wanted.includes(v))) return false;
  }
  return true;
}


export const FILTER_KEYS = Object.keys(FILTER_FIELDS) as (keyof SearchFilters)[];

/** Lecture / écriture des filtres dans l'URL (la requête texte n'y figure jamais). */
export function filtersFromParams(p: URLSearchParams): SearchFilters {
  const f: SearchFilters = {};
  for (const k of FILTER_KEYS) {
    const v = p.get(k);
    if (v) f[k] = v.split(",").filter(Boolean);
  }
  return f;
}

export function filtersToParams(f: SearchFilters, base = new URLSearchParams()): URLSearchParams {
  const p = new URLSearchParams(base);
  for (const k of FILTER_KEYS) {
    const v = f[k];
    if (v?.length) p.set(k, v.join(","));
    else p.delete(k);
  }
  p.delete("q");
  return p;
}
