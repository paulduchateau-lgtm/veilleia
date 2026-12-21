import { describe, expect, it } from "vitest";
import { buildCatalog, isPublic, planEmbeddings, type RawTables } from "@/lib/data/build";
import { loadSyntheticTables } from "@/lib/data/synthetic";
import { useCaseSchema } from "@/lib/schema";

const tables = () => loadSyntheticTables(0);

describe("schéma et validation", () => {
  it("le jeu synthétique est entièrement valide", () => {
    const c = buildCatalog(tables(), "synthetic");
    expect(c.meta.rejected).toEqual([]);
    expect(c.useCases.length).toBe(32);
    expect(c.useCases.every((u) => u.reference_type === "synthetic" && u.company.includes("(fictif)"))).toBe(true);
  });

  it("les cellules vides deviennent null et les listes Sheets sont découpées", () => {
    const base = tables().useCases[0].data;
    const r = useCaseSchema.parse({ ...base, baseline: "  ", tags: "erp; ADV;\nfacture", risks: "- risque 1\n- risque 2" });
    expect(r.baseline).toBeNull();
    expect(r.tags).toEqual(["erp", "ADV", "facture"]);
    expect(r.risks).toEqual(["risque 1", "risque 2"]);
  });

  it("une référence interne est refusée par le modèle de données", () => {
    const base = tables().useCases[0].data;
    expect(useCaseSchema.safeParse({ ...base, reference_type: "internal" }).success).toBe(false);
  });

  it("un identifiant en double est rejeté et signalé", () => {
    const t = tables();
    const dup = { ...t.useCases[0], row: 99, data: { ...t.useCases[0].data, slug: "autre-slug" } };
    const c = buildCatalog({ ...t, useCases: [...t.useCases, dup] }, "synthetic");
    expect(c.meta.rejected.some((r) => r.row === 99 && r.issues[0].includes("double"))).toBe(true);
  });
});

describe("règles de visibilité", () => {
  const c = buildCatalog(tables(), "synthetic");
  const byStatus = (s: string) => c.useCases.filter((u) => u.status === s);

  it("brouillon, à vérifier et archivé ne sont jamais publics", () => {
    for (const s of ["draft", "to_review", "archived"]) {
      expect(byStatus(s).length).toBeGreaterThan(0);
      expect(byStatus(s).some((u) => isPublic(u))).toBe(false);
    }
  });

  it("une fiche publiée de niveau D reste masquée", () => {
    const u = { ...byStatus("published")[0], evidence_level: "D" as const };
    expect(isPublic(u)).toBe(false);
  });

  it("les fiches synthétiques peuvent être masquées globalement", () => {
    expect(isPublic(byStatus("published")[0], { hideSynthetic: true })).toBe(false);
  });

  it("une fiche passée de brouillon à publiée apparaît", () => {
    const t = tables();
    const draft = t.useCases.find((r) => r.data.status === "draft")!;
    draft.data = { ...draft.data, status: "published", evidence_level: "C" };
    const c2 = buildCatalog(t, "synthetic");
    expect(isPublic(c2.useCases.find((u) => u.id === draft.data.id)!)).toBe(true);
  });
});

describe("index incrémental", () => {
  it("toutes les fiches non archivées ont un embedding à jour", () => {
    const plan = planEmbeddings(buildCatalog(tables(), "synthetic"));
    expect(plan.toEncode).toEqual([]);
    expect(plan.upToDate.length).toBe(31);
  });

  it("modifier une fiche ne demande de ré-encoder qu'elle seule", () => {
    const t: RawTables = tables();
    t.useCases[4].data = { ...t.useCases[4].data, solution: `${t.useCases[4].data.solution} Ajout.` };
    const plan = planEmbeddings(buildCatalog(t, "synthetic"));
    expect(plan.toEncode.map((p) => p.id)).toEqual([t.useCases[4].data.id]);
  });
});
