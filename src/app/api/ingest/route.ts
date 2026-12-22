import { revalidatePath, revalidateTag } from "next/cache";
import { env } from "@/lib/env";
import { bearerMatches } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { CATALOG_GENERATION_TAG, loadRawTables } from "@/lib/data/catalog";
import { ingestPayloadSchema, MAX_INGEST_BYTES } from "@/lib/ingest/schema";
import { planIngest } from "@/lib/ingest/plan";
import { applyPlan } from "@/lib/ingest/apply";

/**
 * POST /api/ingest — alimentation par la veille hebdomadaire.
 * Authentification : Authorization: Bearer <INGEST_SECRET>. Les fiches sont créées en `published`
 * (`to_review` si preuve D) et visibles sans attendre la synchronisation.
 * Journalisation : uniquement des compteurs, jamais le contenu.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(req: Request) {
  if (!env.ingestSecret) return json({ error: "Ingestion désactivée : INGEST_SECRET non configuré" }, 503);
  if (!bearerMatches(req.headers.get("authorization"), env.ingestSecret)) return json({ error: "unauthorized" }, 401);

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`ingest:${ip}`, 10, 60_000)) return json({ error: "rate_limited", retry_after_seconds: 60 }, 429);

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_INGEST_BYTES) return json({ error: "payload_too_large", max_bytes: MAX_INGEST_BYTES }, 413);
  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_INGEST_BYTES) return json({ error: "payload_too_large", max_bytes: MAX_INGEST_BYTES }, 413);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const parsed = ingestPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return json(
      {
        error: "validation_failed",
        issues: parsed.error.issues.slice(0, 50).map((i) => ({ path: i.path.join("."), message: i.message })),
      },
      422,
    );
  }

  try {
    const { raw: tables, source } = await loadRawTables();
    const plan = planIngest(parsed.data, tables);
    const canWrite = source === "google_sheets" && env.google;
    if (!canWrite) plan.report.mode = "dry_run_no_sheets";
    else if (!parsed.data.dry_run) {
      await applyPlan(plan, env.google!);
      revalidateTag(CATALOG_GENERATION_TAG, { expire: 0 });
      revalidatePath("/", "layout");
    }

    const r = plan.report;
    console.log(
      JSON.stringify({
        event: "ingest",
        mode: r.mode,
        inserted: r.inserted.length,
        updated: r.updated.length,
        unchanged: r.unchanged.length,
        rejected: r.rejected.length,
        warnings: r.warnings.length,
      }),
    );
    return json(r, r.mode === "applied" && r.inserted.length ? 201 : 200);
  } catch (e) {
    console.error(JSON.stringify({ event: "ingest_failed", message: e instanceof Error ? e.message : "unknown" }));
    return json({ error: "ingest_failed", message: e instanceof Error ? e.message : "Erreur inconnue" }, 502);
  }
}

export function GET() {
  return json({ error: "method_not_allowed", hint: "POST un JSON conforme à docs/ingestion.schema.json" }, 405);
}
