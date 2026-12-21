import { getPublicCatalog } from "@/lib/data/catalog";
import { exportCsv, exportJson, exportSourcesCsv } from "@/lib/export";
import { env } from "@/lib/env";

/**
 * GET /api/export?format=json|csv|sources-csv[&ids=ID1,ID2]
 * Exporte uniquement les fiches publiées (connaissances publiques). Sans `ids` : toute la bibliothèque.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const format = url.searchParams.get("format") ?? "json";
  const ids = url.searchParams.get("ids")?.split(",").map((s) => s.trim()).filter((s) => /^[A-Za-z0-9_-]{2,64}$/.test(s));
  const c = await getPublicCatalog();
  const useCases = ids?.length ? c.useCases.filter((u) => ids.includes(u.id)) : c.useCases;
  const sources = c.sources.filter((s) => useCases.some((u) => u.id === s.use_case_id));
  const stamp = new Date().toISOString().slice(0, 10);
  const name = ids?.length === 1 ? useCases[0]?.slug ?? "fiche" : `bibliotheque-ia-${stamp}`;

  if (format === "csv") {
    return new Response(exportCsv(useCases, { tax: c.tax, sources, siteUrl: env.siteUrl }), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}.csv"` },
    });
  }
  if (format === "sources-csv") {
    return new Response(exportSourcesCsv(sources), {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}-sources.csv"` },
    });
  }
  return new Response(JSON.stringify(exportJson(useCases, sources, c.tax, env.siteUrl), null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", "content-disposition": `attachment; filename="${name}.json"` },
  });
}
