import { revalidatePath, revalidateTag } from "next/cache";
import { env } from "@/lib/env";
import { bearerMatches } from "@/lib/auth/session";
import { CATALOG_GENERATION_TAG, getCatalog, loadFreshCatalog, primeCatalog } from "@/lib/data/catalog";
import { isPublic, planEmbeddings } from "@/lib/data/build";

/**
 * Synchronisation Google Sheets → site.
 * - GET : appelé par Vercel Cron (Authorization: Bearer CRON_SECRET).
 * - POST : déclenchement manuel (Authorization: Bearer SYNC_SECRET).
 * La nouvelle version n'est adoptée que si elle est valide ; sinon le dernier catalogue valide est conservé.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(req: Request) {
  const auth = req.headers.get("authorization");
  if (!bearerMatches(auth, env.syncSecret) && !bearerMatches(auth, env.cronSecret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const started = Date.now();
  let previous: Awaited<ReturnType<typeof getCatalog>> | null = null;
  try {
    previous = await getCatalog();
  } catch {
    /* pas de catalogue précédent */
  }
  try {
    const fresh = await loadFreshCatalog();
    const publicNow = fresh.useCases.filter((u) => isPublic(u)).length;
    const publicBefore = previous ? previous.useCases.filter((u) => isPublic(u)).length : 0;
    // Garde-fou : une chute brutale (onglet vidé, mauvais classeur) n'est pas adoptée automatiquement.
    if (previous && publicBefore >= 10 && publicNow < publicBefore * 0.5) {
      return Response.json(
        {
          status: "kept_previous",
          reason: `Le nombre de fiches publiées passe de ${publicBefore} à ${publicNow} : synchronisation refusée, vérifier le classeur.`,
        },
        { status: 409 },
      );
    }
    const changed = new Set<string>();
    if (previous) {
      const before = new Map(previous.useCases.map((u) => [u.id, JSON.stringify(u)]));
      for (const u of fresh.useCases) if (before.get(u.id) !== JSON.stringify(u)) changed.add(u.id);
      for (const id of before.keys()) if (!fresh.useCases.some((u) => u.id === id)) changed.add(id);
    }
    primeCatalog(fresh);
    // Invalide le tampon partagé : toutes les instances rechargeront Sheets à leur prochaine requête.
    revalidateTag(CATALOG_GENERATION_TAG, { expire: 0 });
    revalidatePath("/", "layout");
    const plan = planEmbeddings(fresh);
    const body = {
      status: "ok",
      source: fresh.meta.source,
      synced_at: fresh.meta.syncedAt,
      duration_ms: Date.now() - started,
      use_cases: fresh.useCases.length,
      published: publicNow,
      changed_rows: previous ? changed.size : null,
      rejected_rows: fresh.meta.rejected.length,
      embeddings: {
        up_to_date: plan.upToDate.length,
        to_encode: plan.toEncode.length,
        note: plan.toEncode.length
          ? "Fiches encodées localement dans le navigateur en attendant `npm run embed` (ou l'action GitHub planifiée)."
          : "Index sémantique à jour.",
      },
    };
    console.log(JSON.stringify({ event: "sync", ...body, embeddings: undefined }));
    return Response.json(body);
  } catch (e) {
    console.error(JSON.stringify({ event: "sync_failed", message: e instanceof Error ? e.message : "unknown" }));
    return Response.json(
      { status: "error", kept_previous: !!previous, message: e instanceof Error ? e.message : "Erreur inconnue" },
      { status: 502 },
    );
  }
}

export const GET = handle;
export const POST = handle;
