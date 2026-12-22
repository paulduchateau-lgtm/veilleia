import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ingestPayloadSchema, type IngestPayload } from "@/lib/ingest/schema";
import { planIngest } from "@/lib/ingest/plan";
import { canonicalUrl, checkPublicUrl, scanRecord } from "@/lib/ingest/guards";
import { loadSyntheticTables } from "@/lib/data/synthetic";
import type { RawTables } from "@/lib/data/build";
import { objectToRow, rowsToObjects, USE_CASE_COLUMNS } from "@/lib/sheets/columns";

const example = (): IngestPayload =>
  ingestPayloadSchema.parse(JSON.parse(readFileSync("docs/examples/ingest-example.json", "utf8")));

/** Simule l'écriture d'un plan dans les tables (comme Google Sheets). */
function applyInMemory(t: RawTables, plan: ReturnType<typeof planIngest>): RawTables {
  let row = 1000;
  return {
    ...t,
    useCases: [...t.useCases, ...plan.insertUseCases.map((u) => ({ row: row++, data: u as unknown as Record<string, unknown> }))],
    sources: [...t.sources, ...plan.insertSources.map((s) => ({ row: row++, data: s as unknown as Record<string, unknown> }))],
    demos: [...t.demos, ...plan.insertDemos.map((d) => ({ row: row++, data: d as unknown as Record<string, unknown> }))],
    editions: plan.edition ? [...t.editions, { row: row++, data: plan.edition.edition as unknown as Record<string, unknown> }] : t.editions,
  };
}

describe("schéma d'ingestion", () => {
  it("accepte l'exemple documenté", () => {
    expect(() => example()).not.toThrow();
  });
  it("refuse une référence interne", () => {
    const p = JSON.parse(readFileSync("docs/examples/ingest-example.json", "utf8"));
    p.use_cases[0].reference_type = "internal";
    expect(ingestPayloadSchema.safeParse(p).success).toBe(false);
  });
  it("refuse une fiche sans source", () => {
    const p = JSON.parse(readFileSync("docs/examples/ingest-example.json", "utf8"));
    p.use_cases[0].sources = [];
    expect(ingestPayloadSchema.safeParse(p).success).toBe(false);
  });
  it("refuse de forcer le statut publié", () => {
    const p = JSON.parse(readFileSync("docs/examples/ingest-example.json", "utf8"));
    p.use_cases[0].status = "published";
    expect(ingestPayloadSchema.safeParse(p).success).toBe(false);
  });
});

describe("garde-fous du périmètre public", () => {
  it("rejette les URL d'intranet et de stockage privé", () => {
    for (const u of ["https://contoso.sharepoint.com/sites/x", "https://drive.google.com/file/d/1", "http://intranet.corp/doc", "https://192.168.1.4/a", "https://x.org/a?token=abc"]) {
      expect(checkPublicUrl(u)).not.toBeNull();
    }
    expect(checkPublicUrl("https://www.example.org/etude")).toBeNull();
  });
  it("détecte marqueurs confidentiels et données personnelles", () => {
    expect(scanRecord({ notes: "Document strictement CONFIDENTIEL" }, "x")[0]).toContain("confidentiel");
    expect(scanRecord({ notes: "contact : jean.dupont@acme.fr" }, "x")[0]).toContain("e-mail");
    expect(scanRecord({ notes: "appeler le 06 12 34 56 78" }, "x")[0]).toContain("téléphone");
  });
  it("normalise les URL de source", () => {
    expect(canonicalUrl("https://www.Example.org/a/?utm_source=x#top")).toBe(canonicalUrl("http://example.org/a"));
  });
});

describe("planification : statut, idempotence, doublons", () => {
  it("publie automatiquement les nouvelles fiches ; l'édition reste en brouillon", () => {
    const plan = planIngest(example(), loadSyntheticTables(0));
    expect(plan.report.inserted).toHaveLength(1);
    expect(plan.report.inserted[0].status).toBe("published");
    expect(plan.insertUseCases[0].status).toBe("published");
    expect(plan.insertUseCases[0].published_at).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(plan.edition?.edition.status).toBe("draft");
  });
  it("ne publie pas une fiche de niveau de preuve D", () => {
    const p = example();
    p.use_cases[0].evidence_level = "D";
    const plan = planIngest(p, loadSyntheticTables(0));
    expect(plan.insertUseCases[0].status).toBe("to_review");
    expect(plan.insertUseCases[0].published_at).toBeNull();
  });
  it("rejette une version modifiée d'une fiche publiée par la veille", () => {
    const t0 = loadSyntheticTables(0);
    const t1 = applyInMemory(t0, planIngest(example(), t0));
    const p = example();
    p.use_cases[0].solution += " Version corrigée.";
    const plan = planIngest(p, t1);
    expect(plan.updateUseCases).toHaveLength(0);
    expect(plan.report.rejected[0].reasons[0]).toMatch(/publiée/);
  });
  it("une ingestion répétée ne crée pas de doublon", () => {
    const t0 = loadSyntheticTables(0);
    const first = planIngest(example(), t0);
    const t1 = applyInMemory(t0, first);
    const second = planIngest(example(), t1);
    expect(second.report.inserted).toHaveLength(0);
    expect(second.report.unchanged).toHaveLength(1);
    expect(second.insertSources).toHaveLength(0);
    expect(second.insertDemos).toHaveLength(0);
  });
  it("reste idempotente après un aller-retour par Google Sheets (listes relues en texte)", () => {
    const t0 = loadSyntheticTables(0);
    const first = planIngest(example(), t0);
    // Écriture puis relecture comme dans Sheets : les tableaux deviennent « a; b » ou du texte multiligne.
    const header = [...USE_CASE_COLUMNS];
    const rows = [header, ...first.insertUseCases.map((u) => objectToRow(header, u as unknown as Record<string, unknown>).map((v) => String(v ?? "")))];
    const reread = rowsToObjects(rows).map((r, i) => ({ row: 1000 + i, data: r.data as Record<string, unknown> }));
    const t1 = { ...applyInMemory(t0, { ...first, insertUseCases: [] }), useCases: [...t0.useCases, ...reread] };
    const second = planIngest(example(), t1);
    expect(second.report.updated).toHaveLength(0);
    expect(second.report.unchanged).toHaveLength(1);
  });
  it("met à jour une fiche à vérifier modifiée, sans changer son statut", () => {
    const t0 = loadSyntheticTables(0);
    const first = planIngest(example(), t0);
    first.insertUseCases[0].status = "to_review";
    const t1 = applyInMemory(t0, first);
    const p = example();
    p.use_cases[0].solution += " Version corrigée.";
    const plan = planIngest(p, t1);
    expect(plan.report.updated).toHaveLength(1);
    expect(plan.updateUseCases[0].uc.status).toBe("to_review");
  });
  it("ne modifie jamais une fiche déjà publiée", () => {
    const t = loadSyntheticTables(0);
    const p = example();
    p.use_cases[0].id = "SYN-UC-001";
    const plan = planIngest(p, t);
    expect(plan.report.rejected[0].reasons[0]).toMatch(/publiée/);
  });
  it("rejette un doublon (même source, même entreprise) sous un autre identifiant", () => {
    const t0 = loadSyntheticTables(0);
    const t1 = applyInMemory(t0, planIngest(example(), t0));
    const p = example();
    p.use_cases[0].title = "Titre reformulé par la veille";
    const plan = planIngest(p, t1);
    expect(plan.report.rejected[0]?.reasons[0]).toMatch(/Doublon/);
  });
  it("conserve deux projets distincts d'une même entreprise", () => {
    const t0 = loadSyntheticTables(0);
    const t1 = applyInMemory(t0, planIngest(example(), t0));
    const p = example();
    const uc = p.use_cases[0];
    uc.title = "Prévision des volumes de commandes par entrepôt";
    uc.business_process = "plan_to_produce";
    uc.business_problem = "Les entrepôts sous-estiment les pics saisonniers et manquent de préparateurs.";
    uc.sources[0].source_url = "https://example.org/cas/grossiste-prevision";
    const plan = planIngest(p, t1);
    expect(plan.report.inserted).toHaveLength(1);
    expect(plan.report.warnings.some((w) => w.message.includes("projet distinct"))).toBe(true);
  });
  it("rejette une fiche contenant une URL interne", () => {
    const p = example();
    p.use_cases[0].sources[0].source_url = "https://acme.sharepoint.com/sites/missions/doc.pdf";
    const plan = planIngest(p, loadSyntheticTables(0));
    expect(plan.report.inserted).toHaveLength(0);
    expect(plan.report.rejected[0].reasons.join(" ")).toMatch(/non public/);
  });
});
