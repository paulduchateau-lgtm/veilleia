import { getPublicCatalog } from "@/lib/data/catalog";
import { toSearchIndex } from "@/lib/data/search-docs";

/**
 * Index public des fiches publiées (texte + embeddings précalculés), téléchargé par le Web Worker.
 * Ne reçoit aucun paramètre de recherche : la requête utilisateur reste dans le navigateur.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const payload = toSearchIndex(await getPublicCatalog());
  return Response.json(payload, {
    headers: { "cache-control": "private, max-age=60, stale-while-revalidate=600" },
  });
}
