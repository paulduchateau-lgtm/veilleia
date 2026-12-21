/**
 * Validation et assemblage du catalogue à partir des tables brutes (Sheets ou jeu synthétique).
 * Module pur : testable sans réseau.
 */
import { createHash } from "node:crypto";
import { canonicalText, CANONICAL_VERSION, EMBEDDING_MODEL } from "../canonical";
import {
  type Catalog,
  type CatalogMeta,
  type Demo,
  demoSchema,
  type Edition,
  editionSchema,
  type Source,
  sourceSchema,
  type StoredEmbedding,
  type TaxonomyEntry,
  taxonomyEntrySchema,
  type UseCase,
  useCaseSchema,
} from "../schema";
import { indexTaxonomy, mergeTaxonomy, type TaxonomyIndex } from "../taxonomy";
import type { z } from "zod";

export interface RawRecord {
  row: number;
  data: Record<string, unknown>;
}

export interface RawTables {
  useCases: RawRecord[];
  sources: RawRecord[];
  demos: RawRecord[];
  editions: RawRecord[];
  taxonomy: RawRecord[];
  embeddings: RawRecord[];
}

type Rejected = CatalogMeta["rejected"];

function parseAll<S extends z.ZodTypeAny>(
  sheet: string,
  rows: RawRecord[],
  schema: S,
  rejected: Rejected,
): z.infer<S>[] {
  const out: z.infer<S>[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const res = schema.safeParse(r.data);
    const rawId = typeof r.data.id === "string" ? r.data.id : null;
    if (!res.success) {
      rejected.push({
        sheet,
        row: r.row,
        id: rawId,
        issues: res.error.issues.slice(0, 5).map((i) => `${i.path.join(".") || "ligne"} : ${i.message}`),
      });
      continue;
    }
    const id = (res.data as { id?: string }).id;
    if (id) {
      if (seen.has(id)) {
        rejected.push({ sheet, row: r.row, id, issues: ["Identifiant en double : ligne ignorée"] });
        continue;
      }
      seen.add(id);
    }
    out.push(res.data);
  }
  return out;
}

export function contentHash(text: string): string {
  return createHash("sha256").update(`${CANONICAL_VERSION}\n${EMBEDDING_MODEL}\n${text}`).digest("hex").slice(0, 16);
}

export function buildCatalog(raw: RawTables, source: CatalogMeta["source"]): Catalog {
  const rejected: Rejected = [];

  const taxonomy: TaxonomyEntry[] = mergeTaxonomy(parseAll("Taxonomie", raw.taxonomy, taxonomyEntrySchema, rejected));

  let useCases: UseCase[] = parseAll("Use_cases", raw.useCases, useCaseSchema, rejected);
  const slugs = new Set<string>();
  useCases = useCases.filter((u) => {
    if (slugs.has(u.slug)) {
      rejected.push({ sheet: "Use_cases", row: -1, id: u.id, issues: [`Slug en double : ${u.slug}`] });
      return false;
    }
    slugs.add(u.slug);
    return true;
  });
  const ids = new Set(useCases.map((u) => u.id));

  const sources: Source[] = parseAll("Sources", raw.sources, sourceSchema, rejected).filter((s) => {
    if (ids.has(s.use_case_id)) return true;
    rejected.push({ sheet: "Sources", row: -1, id: s.id, issues: [`Fiche inconnue : ${s.use_case_id}`] });
    return false;
  });
  const demos: Demo[] = parseAll("Demonstrateurs", raw.demos, demoSchema, rejected).filter((d) => {
    if (ids.has(d.use_case_id)) return true;
    rejected.push({ sheet: "Demonstrateurs", row: -1, id: d.id, issues: [`Fiche inconnue : ${d.use_case_id}`] });
    return false;
  });
  const editions: Edition[] = parseAll("Editions", raw.editions, editionSchema, rejected);

  const embeddings: Record<string, StoredEmbedding> = {};
  for (const r of raw.embeddings) {
    const d = r.data as Record<string, string>;
    if (d.id && d.hash && d.vector && (d.model ?? EMBEDDING_MODEL) === EMBEDDING_MODEL) {
      embeddings[d.id] = { hash: d.hash, model: d.model ?? EMBEDDING_MODEL, vector: d.vector };
    }
  }

  return {
    useCases,
    sources,
    demos,
    editions,
    taxonomy,
    embeddings,
    meta: { source, syncedAt: new Date().toISOString(), rejected },
  };
}

/** Une fiche est visible si publiée, d'un niveau de preuve publiable (A à C) et non masquée. */
export function isPublic(uc: UseCase, opts: { hideSynthetic?: boolean } = {}): boolean {
  if (uc.status !== "published") return false;
  if (uc.evidence_level === "D") return false;
  if (opts.hideSynthetic && uc.reference_type === "synthetic") return false;
  return true;
}

export interface IndexPlan {
  upToDate: string[];
  toEncode: { id: string; hash: string; text: string }[];
}

/** Calcule les fiches dont l'embedding est absent ou périmé (hash du texte canonique). */
export function planEmbeddings(catalog: Catalog, tax: TaxonomyIndex = indexTaxonomy(catalog.taxonomy)): IndexPlan {
  const plan: IndexPlan = { upToDate: [], toEncode: [] };
  for (const uc of catalog.useCases) {
    if (uc.status === "archived") continue;
    const text = canonicalText(uc, tax);
    const hash = contentHash(text);
    if (catalog.embeddings[uc.id]?.hash === hash) plan.upToDate.push(uc.id);
    else plan.toEncode.push({ id: uc.id, hash, text });
  }
  return plan;
}
