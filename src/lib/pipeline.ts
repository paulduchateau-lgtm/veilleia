/**
 * Contrôle de la chaîne de publication : ce que dit le classeur, comparé à ce que sert réellement le site.
 * Module pur (aucun réseau) : la route /api/pipeline fournit les observations faites sur le front.
 */
import { isPublic } from "./data/build";
import type { Catalog, UseCase } from "./schema";

/** Nombre de pages de fiches ouvertes à chaque contrôle (les autres sont vérifiées par l'index du catalogue). */
export const MAX_PAGE_CHECKS = 20;

export type Stage = "draft" | "to_review" | "archived" | "hidden" | "online" | "not_online";

export interface PipelineIssue {
  code:
    | "source_not_sheets"
    | "front_unreachable"
    | "row_rejected"
    | "hidden_level_d"
    | "missing_from_front"
    | "still_on_front"
    | "page_error"
    | "page_outdated";
  id: string | null;
  message: string;
  /** sync : une synchronisation peut suffire ; human : une correction dans le classeur ou la configuration est nécessaire. */
  fix: "sync" | "human";
}

export interface PageObservation {
  status: number;
  hasTitle: boolean;
}

export interface FrontObservation {
  /** Identifiants servis par l'index du catalogue ; null si le site n'a pas répondu correctement. */
  servedIds: string[] | null;
  /** Pages ouvertes, par identifiant de fiche. */
  pages: Map<string, PageObservation>;
}

export interface PipelineReport {
  status: "ok" | "attention";
  checked_at: string;
  source: Catalog["meta"]["source"];
  counts: { total: number; expected_online: number; served: number | null; pages_checked: number };
  items: { id: string; title: string; stage: Stage; url: string | null; page_checked: boolean; synthetic: boolean; updated_at: string | null }[];
  rejected_linked_rows: number;
  issues: PipelineIssue[];
}

const recency = (u: UseCase) => [u.published_at ?? "", u.updated_at ?? ""].sort().at(-1)!;

/** Fiches dont la page est ouverte : d'abord celles demandées, puis les plus récentes. */
export function selectPages(catalog: Catalog, requested: string[], hideSynthetic: boolean): UseCase[] {
  const wanted = new Set(requested);
  return catalog.useCases
    .filter((u) => isPublic(u, { hideSynthetic }))
    .sort((a, b) => Number(wanted.has(b.id)) - Number(wanted.has(a.id)) || recency(b).localeCompare(recency(a)))
    .slice(0, MAX_PAGE_CHECKS);
}

/** Le HTML rendu par React échappe ces caractères : on compare la forme échappée. */
export function pageHasTitle(html: string, title: string): boolean {
  const escaped = title
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
  return html.includes(escaped);
}

export function buildPipelineReport(
  catalog: Catalog,
  front: FrontObservation,
  opts: { hideSynthetic: boolean; siteUrl: string },
): PipelineReport {
  const issues: PipelineIssue[] = [];
  const served = front.servedIds ? new Set(front.servedIds) : null;
  const known = new Set(catalog.useCases.map((u) => u.id));
  let expected = 0;

  if (catalog.meta.source !== "google_sheets") {
    issues.push({ code: "source_not_sheets", id: null, fix: "human", message: "Le site n'est pas branché sur Google Sheets : aucune fiche ingérée ne peut être publiée." });
  }
  if (!served) {
    issues.push({ code: "front_unreachable", id: null, fix: "human", message: "Le catalogue du site n'a pas répondu correctement." });
  }

  const items = catalog.useCases.map((u) => {
    const visible = isPublic(u, { hideSynthetic: opts.hideSynthetic });
    const page = front.pages.get(u.id);
    let stage: Stage;
    if (visible) {
      expected++;
      const before = issues.length;
      if (served && !served.has(u.id)) {
        issues.push({ code: "missing_from_front", id: u.id, fix: "sync", message: `« ${u.title} » est publiée dans le classeur mais absente du catalogue en ligne.` });
      }
      if (page && page.status !== 200) {
        issues.push({ code: "page_error", id: u.id, fix: "sync", message: `La page de « ${u.title} » ne s'ouvre pas (${page.status || "pas de réponse"}).` });
      } else if (page && !page.hasTitle) {
        issues.push({ code: "page_outdated", id: u.id, fix: "sync", message: `La page de « ${u.title} » n'affiche pas le titre actuel du classeur.` });
      }
      stage = served && issues.length === before ? "online" : "not_online";
    } else {
      if (served?.has(u.id)) {
        issues.push({ code: "still_on_front", id: u.id, fix: "sync", message: `« ${u.title} » n'est plus publiée dans le classeur mais reste en ligne.` });
      }
      if (u.status === "published") {
        stage = "hidden";
        // Les données de démonstration ne demandent aucune action éditoriale.
        if (u.evidence_level === "D" && u.reference_type !== "synthetic") {
          issues.push({ code: "hidden_level_d", id: u.id, fix: "human", message: `« ${u.title} » est publiée mais masquée : niveau de preuve D.` });
        }
      } else stage = u.status;
    }
    return {
      id: u.id,
      title: u.title,
      stage,
      url: visible ? `${opts.siteUrl}/use-cases/${u.slug}` : null,
      page_checked: !!page,
      synthetic: u.reference_type === "synthetic",
      updated_at: u.updated_at,
    };
  });

  for (const id of served ?? []) {
    if (!known.has(id)) issues.push({ code: "still_on_front", id, fix: "sync", message: `La fiche ${id} a été supprimée du classeur mais reste en ligne.` });
  }

  // Les lignes liées (sources, démonstrateurs, éditions) rejetées ne bloquent pas une fiche : simple compteur.
  let linked = 0;
  for (const r of catalog.meta.rejected) {
    if (r.sheet === "Use_cases") {
      issues.push({ code: "row_rejected", id: r.id, fix: "human", message: `Ligne du classeur${r.row > 0 ? ` n° ${r.row}` : ""} (${r.id ?? "sans id"}) ignorée : ${r.issues.join(" ; ")}` });
    } else linked++;
  }

  return {
    status: issues.length ? "attention" : "ok",
    checked_at: new Date().toISOString(),
    source: catalog.meta.source,
    counts: { total: catalog.useCases.length, expected_online: expected, served: served?.size ?? null, pages_checked: front.pages.size },
    items,
    rejected_linked_rows: linked,
    issues,
  };
}
