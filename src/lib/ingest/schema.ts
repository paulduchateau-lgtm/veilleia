/**
 * Schéma du JSON d'ingestion (veille hebdomadaire → bibliothèque).
 * Les fiches ingérées sont toujours des références publiques. Elles sont publiées automatiquement,
 * sauf celles de niveau de preuve D (`to_review`). Les sources et démonstrateurs sont imbriqués dans chaque fiche.
 */
import { z } from "zod";
import { demoBaseSchema, editionSchema, sourceSchema, useCaseSchema } from "../schema";

export const INGEST_SCHEMA_VERSION = "1.0";
export const MAX_INGEST_BYTES = 1_000_000;
export const MAX_USE_CASES = 50;

const ingestSource = sourceSchema
  .omit({ id: true, use_case_id: true })
  .extend({ source_url: z.string().trim().url().max(2000) }); // URL obligatoire : la source doit être vérifiable

const ingestDemo = demoBaseSchema
  .omit({ id: true, use_case_id: true })
  .extend({ status: demoBaseSchema.shape.status.default("to_qualify") });

export const ingestUseCaseSchema = useCaseSchema
  .omit({ status: true, reference_type: true, published_at: true, updated_at: true, slug: true, id: true, edition_id: true })
  .extend({
    id: useCaseSchema.shape.id.optional(),
    slug: useCaseSchema.shape.slug.optional(),
    /** Seule valeur admise : les références internes sont exclues de cette application. */
    reference_type: z.literal("public").default("public"),
    sources: z.array(ingestSource).min(1, "Au moins une source publique avec URL est requise").max(10),
    demonstrators: z.array(ingestDemo).max(5).default([]),
  })
  .strict();

export const ingestPayloadSchema = z
  .object({
    schema_version: z.literal(INGEST_SCHEMA_VERSION),
    dry_run: z.boolean().default(false),
    edition: editionSchema.omit({ status: true }).optional(),
    use_cases: z.array(ingestUseCaseSchema).max(MAX_USE_CASES),
  })
  .strict();

export type IngestPayload = z.infer<typeof ingestPayloadSchema>;
export type IngestUseCase = z.infer<typeof ingestUseCaseSchema>;

export interface IngestReport {
  mode: "applied" | "dry_run" | "dry_run_no_sheets";
  inserted: { id: string; slug: string; title: string; status: string }[];
  updated: { id: string; title: string }[];
  unchanged: { id: string }[];
  rejected: { index: number; id: string | null; title: string | null; reasons: string[] }[];
  warnings: { index: number; id: string | null; message: string }[];
  sources_inserted: number;
  demos_inserted: number;
  edition: { id: string; action: "inserted" | "updated" | "unchanged" | "locked" } | null;
}
