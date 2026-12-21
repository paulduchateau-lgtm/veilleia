import "server-only";
import { env } from "../env";
import { buildCatalog, isPublic, type RawTables } from "./build";
import { loadSheetTables } from "./sheets-source";
import { loadSyntheticTables } from "./synthetic";
import type { Catalog, UseCase } from "../schema";
import { indexTaxonomy } from "../taxonomy";

/** Lecture non mise en cache : utilisée par la synchronisation et l'ingestion. */
export async function loadRawTables(): Promise<{ raw: RawTables; source: Catalog["meta"]["source"] }> {
  if (env.dataSource === "google_sheets" && env.google) {
    return { raw: await loadSheetTables(env.google), source: "google_sheets" };
  }
  return { raw: loadSyntheticTables(), source: "synthetic" };
}

export async function loadFreshCatalog(): Promise<Catalog> {
  const { raw, source } = await loadRawTables();
  return buildCatalog(raw, source);
}

/**
 * Cache mémoire par instance (TTL court) avec conservation du dernier catalogue valide :
 * si Google Sheets est indisponible ou renvoie des données invalides, on continue de servir
 * la dernière version chargée. Les pages sont en outre régénérées en ISR (revalidate) et
 * /api/sync force leur régénération après une synchronisation réussie.
 *
 * On n'utilise pas le cache de données Next (unstable_cache) : il refuse les entrées de plus
 * de 2 Mo, taille atteinte dès quelques centaines de fiches avec leurs embeddings.
 */
const TTL_MS = Number(process.env.CATALOG_TTL_SECONDS || 300) * 1000;
let memo: { at: number; catalog: Catalog } | null = null;
let inflight: Promise<Catalog> | null = null;

export async function getCatalog(): Promise<Catalog> {
  if (memo && Date.now() - memo.at < TTL_MS) return memo.catalog;
  if (!inflight) {
    inflight = loadFreshCatalog()
      .then((catalog) => {
        memo = { at: Date.now(), catalog };
        return catalog;
      })
      .catch((err) => {
        console.error(JSON.stringify({ event: "catalog_load_failed", message: String(err?.message ?? err) }));
        if (memo) return memo.catalog; // dernier catalogue valide
        throw err;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Remplace le catalogue en mémoire (après une synchronisation validée). */
export function primeCatalog(catalog: Catalog) {
  memo = { at: Date.now(), catalog };
}

export interface PublicCatalog extends Catalog {
  tax: ReturnType<typeof indexTaxonomy>;
}

/** Vue publique : uniquement les fiches publiées ; sources, démos et éditions filtrées en conséquence. */
export async function getPublicCatalog(): Promise<PublicCatalog> {
  const c = await getCatalog();
  const useCases = c.useCases.filter((u) => isPublic(u, { hideSynthetic: env.hideSynthetic }));
  const ids = new Set(useCases.map((u) => u.id));
  return {
    ...c,
    useCases: useCases.sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? "")),
    sources: c.sources.filter((s) => ids.has(s.use_case_id)),
    demos: c.demos.filter((d) => ids.has(d.use_case_id) && d.status !== "archived"),
    editions: c.editions
      .filter((e) => e.status === "published")
      .map((e) => ({ ...e, use_case_ids: e.use_case_ids.filter((id) => ids.has(id)) }))
      .sort((a, b) => b.edition_date.localeCompare(a.edition_date)),
    tax: indexTaxonomy(c.taxonomy),
  };
}

export async function getPublicUseCase(slug: string): Promise<{ uc: UseCase; catalog: PublicCatalog } | null> {
  const catalog = await getPublicCatalog();
  const uc = catalog.useCases.find((u) => u.slug === slug);
  return uc ? { uc, catalog } : null;
}
