/** Contrat entre le serveur (/api/search-index), le Web Worker et l'interface. */
import type { ClaimNature, CompanySize, EvidenceLevel, KpiType, Level, Maturity } from "../schema";

export interface SearchDoc {
  id: string;
  slug: string;
  title: string;
  company: string;
  country: string | null;
  short_description: string;
  business_problem: string;
  solution: string;
  ai_role: string | null;
  industry: string | null;
  industry_label: string | null;
  business_function: string | null;
  function_label: string | null;
  business_process: string | null;
  process_label: string | null;
  ai_technologies: string[];
  technology_labels: string[];
  vendors: string[];
  tags: string[];
  company_size: CompanySize | null;
  maturity: Maturity | null;
  complexity: Level | null;
  evidence_level: EvidenceLevel;
  commercial_potential: Level | null;
  primary_kpi_label: string | null;
  primary_kpi_value: string | null;
  primary_kpi_type: KpiType | null;
  primary_kpi_claim: ClaimNature | null;
  published_at: string | null;
  last_verified_at: string | null;
  synthetic: boolean;
  /** Texte canonique encodé (sans préfixe E5). */
  canonical: string;
  hash: string;
  /** Embedding précalculé (base64 Float32) si à jour, sinon null : le worker l'encode localement. */
  vector: string | null;
}

export interface SearchIndexPayload {
  version: number;
  model: string;
  generatedAt: string;
  docs: SearchDoc[];
}

export interface SearchFilters {
  industry?: string[];
  business_function?: string[];
  business_process?: string[];
  ai_technology?: string[];
  company_size?: string[];
  maturity?: string[];
  complexity?: string[];
  evidence_level?: string[];
}

export type SortKey = "relevance" | "date" | "commercial";

export interface SearchRequest {
  query: string;
  filters: SearchFilters;
  sort: SortKey;
  limit?: number;
}

export interface SearchHit {
  id: string;
  /** Raisons de pertinence, construites à partir des champs de la fiche (jamais un pourcentage). */
  reasons: string[];
  via: ("text" | "semantic")[];
}

export interface SearchResponse {
  hits: SearchHit[];
  total: number;
  mode: "hybrid" | "text" | "browse";
  tookMs: number;
}

export type SemanticState =
  | { status: "idle" }
  | { status: "loading"; progress: number }
  | { status: "indexing"; done: number; total: number }
  | { status: "ready" }
  | { status: "unavailable"; reason: string }
  | { status: "disabled" };

/** Données d'affichage d'une carte de résultat (sans texte canonique ni vecteur). */
export type CardDoc = Omit<SearchDoc, "canonical" | "vector" | "hash" | "solution" | "ai_role" | "vendors">;
