import { env } from "@/lib/env";
import { bearerMatches, createSessionValue, SESSION_COOKIE } from "@/lib/auth/session";
import { loadFreshCatalog } from "@/lib/data/catalog";
import { buildPipelineReport, pageHasTitle, selectPages, type FrontObservation, type PageObservation } from "@/lib/pipeline";
import { rateLimit } from "@/lib/rate-limit";

/**
 * GET /api/pipeline — contrôle de bout en bout, en lecture seule (Authorization: Bearer SYNC_SECRET).
 * Relit le classeur sans cache, puis consulte le site par son URL publique comme le ferait un visiteur connecté :
 * catalogue servi et pages des fiches. `?ids=UC-1,UC-2` : fiches dont la page doit être ouverte en priorité.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TIMEOUT_MS = 12_000;
const CONCURRENCY = 5;

function visit(path: string) {
  const headers: Record<string, string> = {};
  if (env.accessMode === "password") headers.cookie = `${SESSION_COOKIE}=${createSessionValue(env.sessionSecret)}`;
  // redirect manual : une redirection vers /login ne doit pas passer pour une page valide.
  return fetch(`${env.siteUrl}${path}`, { headers, redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
}

async function readServedIds(): Promise<string[] | null> {
  try {
    const res = await visit("/api/search-index");
    if (res.status !== 200) return null;
    const body = (await res.json()) as { docs?: { id: string }[] };
    return Array.isArray(body.docs) ? body.docs.map((d) => d.id) : null;
  } catch {
    return null;
  }
}

async function readPage(slug: string, title: string): Promise<PageObservation> {
  try {
    const res = await visit(`/use-cases/${encodeURIComponent(slug)}`);
    return { status: res.status, hasTitle: res.status === 200 && pageHasTitle(await res.text(), title) };
  } catch {
    return { status: 0, hasTitle: false };
  }
}

export async function GET(req: Request) {
  const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
  if (!bearerMatches(req.headers.get("authorization"), env.syncSecret)) return json({ error: "unauthorized" }, 401);
  if (!rateLimit("pipeline", 10, 60_000)) return json({ error: "rate_limited", retry_after_seconds: 60 }, 429);

  try {
    const catalog = await loadFreshCatalog();
    const requested = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 200);
    const targets = selectPages(catalog, requested, env.hideSynthetic);
    const front: FrontObservation = { servedIds: await readServedIds(), pages: new Map() };
    if (front.servedIds) {
      for (let i = 0; i < targets.length; i += CONCURRENCY) {
        await Promise.all(
          targets.slice(i, i + CONCURRENCY).map(async (u) => front.pages.set(u.id, await readPage(u.slug, u.title))),
        );
      }
    }
    const report = buildPipelineReport(catalog, front, { hideSynthetic: env.hideSynthetic, siteUrl: env.siteUrl });
    console.log(JSON.stringify({ event: "pipeline", status: report.status, ...report.counts, issues: report.issues.length }));
    return json({
      ...report,
      sheet_url: env.google ? `https://docs.google.com/spreadsheets/d/${env.google.spreadsheetId}/edit` : null,
    });
  } catch (e) {
    console.error(JSON.stringify({ event: "pipeline_failed", message: e instanceof Error ? e.message : "unknown" }));
    return json({ error: "pipeline_failed", message: e instanceof Error ? e.message : "Erreur inconnue" }, 502);
  }
}
