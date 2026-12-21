/**
 * Modèle de données de la bibliothèque.
 *
 * Les noms de champs reprennent les en-têtes de colonnes Google Sheets (snake_case, anglais, stables).
 * Toute valeur absente reste `null` : on n'invente jamais une valeur pour compléter une fiche.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------
// Énumérations
// ---------------------------------------------------------------------------

export const COMPANY_SIZES = ["tpe", "pme", "eti", "grand_compte", "inconnu"] as const;
export const MATURITIES = [
  "experimentation",
  "pilot",
  "production_limited",
  "production_industrialized",
  "scaled",
] as const;
export const LEVELS = ["low", "medium", "high"] as const;
export const EVIDENCE_LEVELS = ["A", "B", "C", "D"] as const;
export const USE_CASE_STATUSES = ["draft", "to_review", "published", "archived"] as const;
/**
 * Pas de référence interne dans cette application (addendum sécurité) :
 * seules les références publiques et les fiches synthétiques sont admises.
 */
export const REFERENCE_TYPES = ["public", "synthetic"] as const;
export const KPI_TYPES = [
  "time_saving",
  "cost_saving",
  "productivity",
  "volume_processed",
  "quality",
  "revenue",
  "service_level",
  "other",
] as const;
/** Nature de l'affirmation portée par le chiffre clé. */
export const CLAIM_NATURES = ["documented", "declared", "estimated"] as const;
export const SOURCE_TYPES = [
  "direct_customer_testimony",
  "company_publication",
  "independent_study",
  "institutional_publication",
  "vendor_case_study",
  "trade_press",
  "secondary_source",
] as const;
export const DEMO_STATUSES = [
  "to_qualify",
  "to_develop",
  "in_development",
  "available",
  "archived",
] as const;
export const EDITION_STATUSES = ["draft", "published", "archived"] as const;

export type CompanySize = (typeof COMPANY_SIZES)[number];
export type Maturity = (typeof MATURITIES)[number];
export type Level = (typeof LEVELS)[number];
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];
export type UseCaseStatus = (typeof USE_CASE_STATUSES)[number];
export type ReferenceType = (typeof REFERENCE_TYPES)[number];
export type KpiType = (typeof KPI_TYPES)[number];
export type ClaimNature = (typeof CLAIM_NATURES)[number];
export type SourceType = (typeof SOURCE_TYPES)[number];
export type DemoStatus = (typeof DEMO_STATUSES)[number];

// ---------------------------------------------------------------------------
// Briques
// ---------------------------------------------------------------------------

const MAX_TEXT = 4000;

/** Texte libre facultatif : chaîne vide → null. Pas de HTML attendu (rendu échappé par React). */
const optText = (max = MAX_TEXT) =>
  z.preprocess(
    (v) => (v === undefined || v === null || (typeof v === "string" && v.trim() === "") ? null : v),
    z.string().trim().max(max).nullable(),
  );

const reqText = (max = MAX_TEXT) => z.string().trim().min(1).max(max);

/** Liste : accepte un tableau ou une chaîne séparée par des retours à la ligne (et `;` si `semicolons`). */
const list = (opts: { semicolons?: boolean; maxItems?: number; maxLen?: number } = {}) =>
  z.preprocess(
    (v) => {
      if (v === undefined || v === null) return [];
      if (Array.isArray(v)) return v;
      if (typeof v !== "string") return v;
      const re = opts.semicolons ? /[;\n]/ : /\n/;
      return v
        .split(re)
        .map((s) => s.replace(/^[-•*]\s*/, "").trim())
        .filter(Boolean);
    },
    z.array(z.string().trim().min(1).max(opts.maxLen ?? 1000)).max(opts.maxItems ?? 50),
  );

const isoDate = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? null : v),
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}(-\d{2})?$/, "Date attendue au format AAAA-MM-JJ ou AAAA-MM")
    .nullable(),
);

const optEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(
    (v) => (v === undefined || v === null || v === "" ? null : typeof v === "string" ? v.trim() : v),
    z.enum(values).nullable(),
  );

const optInt = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? null : typeof v === "string" ? Number(v) : v),
  z.number().int().nonnegative().nullable(),
);

const optNumber = z.preprocess(
  (v) => (v === undefined || v === null || v === "" ? null : typeof v === "string" ? Number(v.replace(",", ".")) : v),
  z.number().nonnegative().nullable(),
);

export const idSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{1,63}$/, "Identifiant : lettres, chiffres, - ou _, 2 à 64 caractères");

export const slugSchema = z
  .string()
  .trim()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug : minuscules, chiffres et tirets")
  .max(120);

/** URL publique http(s) uniquement. Le contrôle « pas de domaine interne » est fait dans lib/guards. */
export const publicUrl = z
  .string()
  .trim()
  .url()
  .max(2000)
  .refine((u) => /^https?:\/\//i.test(u), "URL http(s) attendue");

// ---------------------------------------------------------------------------
// Use_cases
// ---------------------------------------------------------------------------

export const useCaseSchema = z.object({
  id: idSchema,
  slug: slugSchema,
  title: reqText(200),
  short_description: reqText(600),
  company: reqText(200),
  country: optText(80),
  company_size: optEnum(COMPANY_SIZES),
  employee_count: optInt,
  industry: optText(80),
  business_function: optText(80),
  business_process: optText(80),
  business_problem: reqText(),
  previous_process: optText(),
  solution: reqText(),
  ai_role: optText(),
  ai_technologies: list({ semicolons: true, maxItems: 20, maxLen: 80 }),
  vendors: list({ semicolons: true, maxItems: 20, maxLen: 120 }),
  data_requirements: optText(),
  data_quality_requirements: optText(),
  integration_requirements: optText(),
  maturity: optEnum(MATURITIES),
  deployment_scope: optText(),
  deployment_date: isoDate,
  complexity: optEnum(LEVELS),
  risks: list({ maxItems: 20 }),
  success_factors: list({ maxItems: 20 }),
  primary_kpi_label: optText(200),
  primary_kpi_value: optText(80),
  primary_kpi_type: optEnum(KPI_TYPES),
  primary_kpi_claim: optEnum(CLAIM_NATURES),
  baseline: optText(),
  measurement_period: optText(200),
  measurement_scope: optText(400),
  documented_benefits: list({ maxItems: 20 }),
  documented_costs: optText(),
  documented_roi: optText(),
  evidence_level: z.enum(EVIDENCE_LEVELS),
  evidence_limitations: optText(),
  demo_potential: optEnum(LEVELS),
  commercial_potential: optEnum(LEVELS),
  qualification_questions: list({ maxItems: 20 }),
  consulting_opportunities: list({ maxItems: 20 }),
  related_use_cases: list({ semicolons: true, maxItems: 20, maxLen: 64 }),
  tags: list({ semicolons: true, maxItems: 30, maxLen: 60 }),
  reference_type: z.enum(REFERENCE_TYPES),
  edition_id: optText(64),
  published_at: isoDate,
  updated_at: isoDate,
  last_verified_at: isoDate,
  status: z.enum(USE_CASE_STATUSES),
});
export type UseCase = z.infer<typeof useCaseSchema>;

// ---------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------

export const sourceSchema = z.object({
  id: idSchema,
  use_case_id: idSchema,
  source_title: reqText(300),
  source_url: publicUrl.nullable().or(z.literal("").transform(() => null)),
  publisher: optText(200),
  publication_date: isoDate,
  source_type: z.enum(SOURCE_TYPES),
  evidence_level: optEnum(EVIDENCE_LEVELS),
  supported_claims: optText(),
  verification_date: isoDate,
  notes: optText(),
});
export type Source = z.infer<typeof sourceSchema>;

// ---------------------------------------------------------------------------
// Demonstrateurs
// ---------------------------------------------------------------------------

export const demoBaseSchema = z.object({
    id: idSchema,
    use_case_id: idSchema,
    title: reqText(200),
    objective: optText(),
    demo_scenario: optText(),
    synthetic_data_requirements: optText(),
    technical_stack: list({ semicolons: true, maxItems: 20, maxLen: 80 }),
    estimated_effort_min_days: optNumber,
    estimated_effort_max_days: optNumber,
    reusable_components: list({ semicolons: true, maxItems: 20, maxLen: 200 }),
    demo_url: publicUrl.nullable().or(z.literal("").transform(() => null)).optional().default(null),
    repository_url: publicUrl.nullable().or(z.literal("").transform(() => null)).optional().default(null),
    status: z.enum(DEMO_STATUSES),
    limitations: optText(),
  });
export const demoSchema = demoBaseSchema.refine(
    (d) =>
      d.estimated_effort_min_days === null ||
      d.estimated_effort_max_days === null ||
      d.estimated_effort_min_days <= d.estimated_effort_max_days,
    { message: "Effort min supérieur à l'effort max", path: ["estimated_effort_min_days"] },
  );
export type Demo = z.infer<typeof demoSchema>;

// ---------------------------------------------------------------------------
// Taxonomie
// ---------------------------------------------------------------------------

export const TAXONOMY_CATEGORIES = [
  "industry",
  "business_function",
  "business_process",
  "ai_technology",
] as const;
export type TaxonomyCategory = (typeof TAXONOMY_CATEGORIES)[number];

const bool = z.preprocess((v) => {
  if (typeof v === "boolean") return v;
  if (v === undefined || v === null || v === "") return true;
  return ["true", "vrai", "1", "oui", "yes", "x"].includes(String(v).trim().toLowerCase());
}, z.boolean());

export const taxonomyEntrySchema = z.object({
  category: z.enum(TAXONOMY_CATEGORIES),
  value: z.string().trim().regex(/^[a-z0-9_]+$/).max(60),
  label: reqText(120),
  parent_value: optText(60),
  description: optText(600),
  sort_order: optInt,
  active: bool,
});
export type TaxonomyEntry = z.infer<typeof taxonomyEntrySchema>;

// ---------------------------------------------------------------------------
// Editions
// ---------------------------------------------------------------------------

export const editionSchema = z.object({
  id: idSchema,
  edition_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: reqText(200),
  executive_summary: optText(),
  market_signals: list({ maxItems: 20 }),
  commercial_recommendations: list({ maxItems: 20 }),
  demo_priorities: list({ maxItems: 20 }),
  use_case_ids: list({ semicolons: true, maxItems: 50, maxLen: 64 }),
  research_period_start: isoDate,
  research_period_end: isoDate,
  limitations: optText(),
  status: z.enum(EDITION_STATUSES),
});
export type Edition = z.infer<typeof editionSchema>;

// ---------------------------------------------------------------------------
// Catalogue assemblé
// ---------------------------------------------------------------------------

export interface Catalog {
  useCases: UseCase[];
  sources: Source[];
  demos: Demo[];
  editions: Edition[];
  taxonomy: TaxonomyEntry[];
  /** Vecteurs précalculés, indexés par id de fiche. */
  embeddings: Record<string, StoredEmbedding>;
  meta: CatalogMeta;
}

export interface StoredEmbedding {
  hash: string;
  model: string;
  /** Float32 little-endian encodé en base64. */
  vector: string;
}

export interface CatalogMeta {
  source: "google_sheets" | "synthetic";
  syncedAt: string;
  /** Lignes rejetées à la validation, sans contenu (id + motif). */
  rejected: { sheet: string; row: number; id: string | null; issues: string[] }[];
}

// ---------------------------------------------------------------------------
// Ordres et libellés d'affichage
// ---------------------------------------------------------------------------

export const MATURITY_LABELS: Record<Maturity, string> = {
  experimentation: "Expérimentation",
  pilot: "Pilote opérationnel",
  production_limited: "Production sur périmètre limité",
  production_industrialized: "Production industrialisée",
  scaled: "Déploiement à l'échelle",
};
export const COMPANY_SIZE_LABELS: Record<CompanySize, string> = {
  tpe: "TPE",
  pme: "PME",
  eti: "ETI",
  grand_compte: "Grand compte",
  inconnu: "Taille inconnue",
};
export const LEVEL_LABELS: Record<Level, string> = { low: "Faible", medium: "Moyenne", high: "Élevée" };
export const POTENTIAL_LABELS: Record<Level, string> = { low: "Faible", medium: "Moyen", high: "Fort" };
export const EVIDENCE_LABELS: Record<EvidenceLevel, { short: string; label: string; description: string }> = {
  A: {
    short: "A",
    label: "Preuve forte",
    description:
      "Résultats documentés par une source indépendante ou une publication primaire détaillée, avec méthodologie exploitable.",
  },
  B: {
    short: "B",
    label: "Preuve intermédiaire",
    description:
      "Témoignage client nominatif ou étude de cas éditeur chiffrée, sans audit indépendant complet.",
  },
  C: {
    short: "C",
    label: "Preuve limitée",
    description: "Déploiement rapporté, résultats peu détaillés ou uniquement qualitatifs.",
  },
  D: {
    short: "D",
    label: "Non vérifié",
    description: "Source insuffisante ou déploiement non confirmé. Non publiable par défaut.",
  },
};
export const KPI_TYPE_LABELS: Record<KpiType, string> = {
  time_saving: "Gain de temps",
  cost_saving: "Économie financière",
  productivity: "Productivité",
  volume_processed: "Volume traité (pas un gain)",
  quality: "Qualité",
  revenue: "Chiffre d'affaires",
  service_level: "Niveau de service",
  other: "Autre indicateur",
};
export const CLAIM_LABELS: Record<ClaimNature, string> = {
  documented: "Fait documenté",
  declared: "Résultat déclaré",
  estimated: "Estimation",
};
export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  direct_customer_testimony: "Témoignage client direct",
  company_publication: "Publication de l'entreprise",
  independent_study: "Étude indépendante",
  institutional_publication: "Publication institutionnelle",
  vendor_case_study: "Étude de cas éditeur",
  trade_press: "Presse spécialisée",
  secondary_source: "Source secondaire",
};
export const DEMO_STATUS_LABELS: Record<DemoStatus, string> = {
  to_qualify: "À qualifier",
  to_develop: "À développer",
  in_development: "En développement",
  available: "Disponible",
  archived: "Archivé",
};
export const STATUS_LABELS: Record<UseCaseStatus, string> = {
  draft: "Brouillon",
  to_review: "À vérifier",
  published: "Publiée",
  archived: "Archivée",
};
