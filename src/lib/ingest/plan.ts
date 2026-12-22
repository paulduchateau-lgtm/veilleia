/**
 * Planification d'une ingestion (module pur) : identifiants stables, idempotence, dédoublonnage.
 * Ne fusionne jamais automatiquement deux projets : un doublon probable est rejeté et signalé.
 */
import { createHash } from "node:crypto";
import type { RawRecord, RawTables } from "../data/build";
import type { Demo, Edition, Source, UseCase } from "../schema";
import { canonicalUrl, lexicalSimilarity, normalizeCompany, scanRecord } from "./guards";
import type { IngestPayload, IngestReport } from "./schema";

const h = (s: string, n = 10) => createHash("sha256").update(s).digest("hex").slice(0, n).toUpperCase();
const today = () => new Date().toISOString().slice(0, 10);

export function slugify(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\(fictif\)/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/, "");
}

/** Champs comparés pour décider si une fiche existante a changé. */
const CONTENT_FIELDS = [
  "title", "short_description", "company", "business_problem", "solution", "ai_role", "primary_kpi_label",
  "primary_kpi_value", "evidence_level", "maturity", "documented_benefits", "evidence_limitations", "tags",
];
const asList = (v: unknown) => (Array.isArray(v) ? v.map(String) : String(v ?? "").split(/[;\n]/).map((s) => s.trim()).filter(Boolean));

/** Empreinte insensible à la forme : une liste relue depuis Sheets (« a; b ») vaut le tableau ["a", "b"] du JSON. */
const fingerprint = (o: Record<string, unknown>) =>
  h(CONTENT_FIELDS.map((f) => asList(o[f]).join("|")).join("\u0001"), 16);

export interface IngestPlan {
  report: IngestReport;
  insertUseCases: UseCase[];
  updateUseCases: { row: number; uc: UseCase }[];
  insertSources: Source[];
  insertDemos: Demo[];
  edition: { row: number | null; edition: Edition } | null;
}

export function planIngest(payload: IngestPayload, existing: RawTables): IngestPlan {
  const report: IngestReport = {
    mode: payload.dry_run ? "dry_run" : "applied",
    inserted: [],
    updated: [],
    unchanged: [],
    rejected: [],
    warnings: [],
    sources_inserted: 0,
    demos_inserted: 0,
    edition: null,
  };
  const plan: IngestPlan = { report, insertUseCases: [], updateUseCases: [], insertSources: [], insertDemos: [], edition: null };

  const exUC = new Map<string, RawRecord>(existing.useCases.map((r) => [String(r.data.id), r]));
  const exSlugs = new Map<string, string>(existing.useCases.map((r) => [String(r.data.slug), String(r.data.id)]));
  const exSourceIds = new Set(existing.sources.map((r) => String(r.data.id)));
  const exDemoIds = new Set(existing.demos.map((r) => String(r.data.id)));
  const urlOwner = new Map<string, string>();
  for (const s of existing.sources) if (s.data.source_url) urlOwner.set(canonicalUrl(String(s.data.source_url)), String(s.data.use_case_id));
  const seenIds = new Set<string>();
  const date = today();

  payload.use_cases.forEach((input, index) => {
    const title = input.title;
    const reasons = [
      ...scanRecord(input as unknown as Record<string, unknown>, "use_case"),
      ...input.sources.flatMap((s, i) => scanRecord(s as unknown as Record<string, unknown>, `sources[${i}]`)),
      ...input.demonstrators.flatMap((d, i) => scanRecord(d as unknown as Record<string, unknown>, `demonstrators[${i}]`)),
    ];
    const firstUrl = canonicalUrl(input.sources[0].source_url);
    const company = normalizeCompany(input.company);
    const id = input.id ?? `UC-${h(`${company}|${firstUrl}|${slugify(title)}`)}`;
    if (seenIds.has(id)) reasons.push("Fiche en double dans la même requête");
    seenIds.add(id);
    if (reasons.length) {
      report.rejected.push({ index, id, title, reasons });
      return;
    }

    const existingRow = exUC.get(id);
    let slug = input.slug ?? slugify(`${title}`);
    const slugOwner = exSlugs.get(slug);
    if (slugOwner && slugOwner !== id) slug = `${slug}-${id.slice(-6).toLowerCase()}`;

    // Publication automatique, sauf preuve D (source insuffisante) : ces fiches attendent une vérification.
    const status: UseCase["status"] = input.evidence_level === "D" ? "to_review" : "published";
    const uc: UseCase = {
      ...(input as unknown as UseCase),
      id,
      slug: existingRow ? String(existingRow.data.slug) : slug,
      reference_type: "public",
      status,
      edition_id: payload.edition?.id ?? null,
      published_at: status === "published" ? date : null,
      updated_at: date,
    };
    delete (uc as unknown as Record<string, unknown>).sources;
    delete (uc as unknown as Record<string, unknown>).demonstrators;

    if (existingRow) {
      const current = String(existingRow.data.status);
      // Comparé avant le verrou : renvoyer le même JSON doit donner « inchangée », même si la fiche est publiée.
      if (fingerprint(existingRow.data) === fingerprint(uc as unknown as Record<string, unknown>)) {
        report.unchanged.push({ id });
      } else if (current === "published" || current === "archived") {
        report.rejected.push({
          index, id, title,
          reasons: [`Fiche déjà ${current === "published" ? "publiée" : "archivée"} : modification manuelle dans Google Sheets uniquement`],
        });
        return;
      } else {
        uc.status = current as UseCase["status"]; // on conserve le statut éditorial en cours
        uc.published_at = null;
        plan.updateUseCases.push({ row: existingRow.row, uc });
        report.updated.push({ id, title });
      }
    } else {
      // Doublons : même source canonique pour la même entreprise.
      const dupByUrl = input.sources
        .map((s) => urlOwner.get(canonicalUrl(s.source_url)))
        .find((owner) => owner && normalizeCompany(String(exUC.get(owner)?.data.company ?? "")) === company);
      if (dupByUrl) {
        report.rejected.push({ index, id, title, reasons: [`Doublon : même source et même entreprise que ${dupByUrl}`] });
        return;
      }
      // Même entreprise, même processus et contenu proche : doublon probable (pas de fusion automatique).
      const text = `${title} ${input.business_problem}`;
      let suspected: string | null = null;
      for (const r of existing.useCases) {
        const sim = lexicalSimilarity(text, `${r.data.title} ${r.data.business_problem}`);
        const sameCompany = normalizeCompany(String(r.data.company)) === company;
        if (sameCompany && r.data.business_process === input.business_process && sim >= 0.35) {
          suspected = String(r.data.id);
          break;
        }
        if (sim >= 0.6) report.warnings.push({ index, id, message: `Contenu très proche de ${r.data.id} (entreprise différente) : à vérifier` });
        else if (sameCompany) report.warnings.push({ index, id, message: `Même entreprise que ${r.data.id}, projet distinct conservé` });
      }
      if (suspected) {
        report.rejected.push({ index, id, title, reasons: [`Doublon probable de ${suspected} (même entreprise, même processus, contenu proche)`] });
        return;
      }
      plan.insertUseCases.push(uc);
      exSlugs.set(uc.slug, id);
      report.inserted.push({ id, slug: uc.slug, title, status: uc.status });
    }

    for (const s of input.sources) {
      const sid = `SRC-${h(`${id}|${canonicalUrl(s.source_url)}`)}`;
      if (exSourceIds.has(sid)) continue;
      exSourceIds.add(sid);
      urlOwner.set(canonicalUrl(s.source_url), id);
      plan.insertSources.push({ ...(s as unknown as Source), id: sid, use_case_id: id, verification_date: s.verification_date ?? null });
    }
    for (const d of input.demonstrators) {
      const did = `DEMO-${h(`${id}|${slugify(d.title)}`)}`;
      if (exDemoIds.has(did)) continue;
      exDemoIds.add(did);
      plan.insertDemos.push({ ...(d as unknown as Demo), id: did, use_case_id: id });
    }
  });

  report.sources_inserted = plan.insertSources.length;
  report.demos_inserted = plan.insertDemos.length;

  if (payload.edition) {
    const e = payload.edition;
    const ex = existing.editions.find((r) => String(r.data.id) === e.id);
    const ids = [...new Set([...asList(ex?.data.use_case_ids), ...e.use_case_ids, ...report.inserted.map((x) => x.id)])];
    const edition: Edition = { ...e, use_case_ids: ids, status: "draft" };
    if (ex && String(ex.data.status) === "published") report.edition = { id: e.id, action: "locked" };
    else {
      plan.edition = { row: ex?.row ?? null, edition };
      report.edition = { id: e.id, action: ex ? "updated" : "inserted" };
    }
  }
  return plan;
}
