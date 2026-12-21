import { describe, expect, it } from "vitest";
import { buildCatalog, isPublic } from "@/lib/data/build";
import { loadSyntheticTables } from "@/lib/data/synthetic";
import { toSearchIndex } from "@/lib/data/search-docs";
import { indexTaxonomy } from "@/lib/taxonomy";
import { createEngine, runSearch } from "@/lib/search/engine";
import { expandQuery, stem } from "@/lib/search/text";
import { filtersFromParams, filtersToParams } from "@/lib/search/filters";

const cat = buildCatalog(loadSyntheticTables(0), "synthetic");
const pub = { ...cat, useCases: cat.useCases.filter((u) => isPublic(u)), tax: indexTaxonomy(cat.taxonomy) };
const engine = createEngine(toSearchIndex(pub).docs);
const search = (query: string, filters = {}) => runSearch(engine, { query, filters, sort: "relevance" }, null);

describe("recherche textuelle (mode dégradé sans modèle)", () => {
  it("trouve une fiche par nom d'entreprise", () => {
    expect(search("Fonderies du Ried").hits[0].id).toBe("SYN-UC-001");
  });
  it("trouve par technologie", () => {
    const ids = search("vision").hits.map((h) => h.id);
    expect(ids).toContain("SYN-UC-006");
  });
  it("tolère une faute de frappe", () => {
    expect(search("maintenace prédictve").hits.slice(0, 3).map((h) => h.id)).toContain("SYN-UC-008");
  });
  it("étend la requête avec les synonymes métier FR/EN", () => {
    const e = expandQuery("invoice matching");
    expect(e.synonyms).toContain(stem("facture"));
    expect(e.synonyms).toContain(stem("rapprochement"));
  });
  it("explique la pertinence à partir des champs de la fiche, sans pourcentage", () => {
    const h = search("rapprochement factures").hits[0];
    expect(h.reasons.length).toBeGreaterThan(0);
    expect(h.reasons.join(" ")).not.toMatch(/%/);
  });
  it("ne renvoie jamais de fiche non publiée", () => {
    const ids = search("notes de frais atypiques").hits.map((h) => h.id);
    expect(ids).not.toContain("SYN-UC-032");
    expect(search("marchés publics clauses").hits.map((h) => h.id)).not.toContain("SYN-UC-027");
  });
});

describe("filtres", () => {
  it("se combinent (ET entre facettes, OU dans une facette)", () => {
    const r = runSearch(engine, { query: "", filters: { business_function: ["finance", "sales_admin"], company_size: ["pme"] }, sort: "date" }, null);
    expect(r.total).toBeGreaterThan(0);
    for (const h of r.hits) {
      const d = engine.byId.get(h.id)!;
      expect(["finance", "sales_admin"]).toContain(d.business_function);
      expect(d.company_size).toBe("pme");
    }
  });
  it("s'appliquent aussi à une recherche texte", () => {
    const r = search("commandes", { industry: ["automotive"] });
    expect(r.hits.every((h) => engine.byId.get(h.id)!.industry === "automotive")).toBe(true);
  });
  it("sont sérialisés dans l'URL, jamais la requête", () => {
    const p = filtersToParams({ industry: ["retail", "agrifood"] }, new URLSearchParams("q=secret&view=list"));
    expect(p.get("q")).toBeNull();
    expect(p.get("view")).toBe("list");
    expect(filtersFromParams(p)).toEqual({ industry: ["retail", "agrifood"] });
  });
});
