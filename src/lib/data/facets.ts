import type { SearchFilters } from "../search/types";
import {
  COMPANY_SIZE_LABELS,
  COMPANY_SIZES,
  EVIDENCE_LABELS,
  LEVEL_LABELS,
  LEVELS,
  MATURITIES,
  MATURITY_LABELS,
  type UseCase,
} from "../schema";
import { activeOptions } from "../taxonomy";
import type { PublicCatalog } from "./catalog";

export interface FacetGroup {
  key: keyof SearchFilters;
  label: string;
  options: { value: string; label: string; count: number }[];
}

export function buildFacets(c: PublicCatalog): FacetGroup[] {
  const count = (pick: (u: UseCase) => (string | null)[]) => {
    const m = new Map<string, number>();
    for (const u of c.useCases) for (const v of pick(u)) if (v) m.set(v, (m.get(v) ?? 0) + 1);
    return m;
  };
  const fromTax = (key: FacetGroup["key"], label: string, cat: Parameters<typeof activeOptions>[1], pick: (u: UseCase) => (string | null)[]): FacetGroup => {
    const counts = count(pick);
    const known = activeOptions(c.taxonomy, cat);
    const options = known.map((o) => ({ ...o, count: counts.get(o.value) ?? 0 }));
    // Valeurs présentes dans les fiches mais absentes de la taxonomie : affichées telles quelles.
    for (const [v, n] of counts) if (!known.some((o) => o.value === v)) options.push({ value: v, label: v, count: n });
    return { key, label, options: options.filter((o) => o.count > 0) };
  };
  const fromEnum = (key: FacetGroup["key"], label: string, values: readonly string[], labels: Record<string, string>, pick: (u: UseCase) => (string | null)[]): FacetGroup => {
    const counts = count(pick);
    return {
      key,
      label,
      options: values.map((v) => ({ value: v, label: labels[v], count: counts.get(v) ?? 0 })).filter((o) => o.count > 0),
    };
  };
  return [
    fromTax("business_function", "Fonction métier", "business_function", (u) => [u.business_function]),
    fromTax("industry", "Secteur", "industry", (u) => [u.industry]),
    fromTax("business_process", "Processus", "business_process", (u) => [u.business_process]),
    fromTax("ai_technology", "Technologie", "ai_technology", (u) => u.ai_technologies),
    fromEnum("company_size", "Taille d'entreprise", COMPANY_SIZES, COMPANY_SIZE_LABELS, (u) => [u.company_size]),
    fromEnum("maturity", "Maturité", MATURITIES, MATURITY_LABELS, (u) => [u.maturity]),
    fromEnum("complexity", "Complexité", LEVELS, LEVEL_LABELS, (u) => [u.complexity]),
    fromEnum(
      "evidence_level",
      "Niveau de preuve",
      ["A", "B", "C"],
      Object.fromEntries(Object.entries(EVIDENCE_LABELS).map(([k, v]) => [k, `${k} · ${v.label}`])),
      (u) => [u.evidence_level],
    ),
  ];
}

export const SEARCH_SUGGESTIONS = [
  "Mon client reçoit des centaines de commandes par mail et doit les ressaisir dans son ERP",
  "Comment réduire le temps passé par les équipes financières à contrôler les factures ?",
  "Cas d'usage IA pour une entreprise industrielle de 200 salariés",
  "Quels usages IA avec des données peu structurées ?",
  "Je prépare un rendez-vous avec un directeur supply chain",
  "Augmenter un ERP sans le remplacer",
];
