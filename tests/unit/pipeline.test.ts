import { describe, expect, it } from "vitest";
import { buildCatalog, isPublic } from "@/lib/data/build";
import { loadSyntheticTables } from "@/lib/data/synthetic";
import { buildPipelineReport, MAX_PAGE_CHECKS, pageHasTitle, selectPages, type FrontObservation } from "@/lib/pipeline";

const opts = { hideSynthetic: false, siteUrl: "https://site.test" };
const catalog = () => buildCatalog(loadSyntheticTables(0), "google_sheets");
const healthy = (c: ReturnType<typeof catalog>): FrontObservation => ({
  servedIds: c.useCases.filter((u) => isPublic(u)).map((u) => u.id),
  pages: new Map(selectPages(c, [], false).map((u) => [u.id, { status: 200, hasTitle: true }])),
});

describe("contrôle de la chaîne de publication", () => {
  it("site conforme au classeur : aucun problème", () => {
    const c = catalog();
    const r = buildPipelineReport(c, healthy(c), opts);
    expect(r.issues).toEqual([]);
    expect(r.status).toBe("ok");
    expect(r.items.filter((i) => i.stage === "online")).toHaveLength(r.counts.expected_online);
  });

  it("signale une fiche publiée absente, une page en erreur et un titre périmé", () => {
    const c = catalog();
    const f = healthy(c);
    const [a, b, d] = [...f.pages.keys()];
    f.servedIds = f.servedIds!.filter((id) => id !== a);
    f.pages.set(b, { status: 404, hasTitle: false });
    f.pages.set(d, { status: 200, hasTitle: false });
    const r = buildPipelineReport(c, f, opts);
    expect(r.issues.map((i) => [i.code, i.id]).sort()).toEqual([["missing_from_front", a], ["page_error", b], ["page_outdated", d]].sort());
    expect(r.issues.every((i) => i.fix === "sync")).toBe(true);
    for (const id of [a, b, d]) expect(r.items.find((i) => i.id === id)!.stage).toBe("not_online");
  });

  it("signale une fiche supprimée ou archivée encore en ligne", () => {
    const c = catalog();
    const f = healthy(c);
    c.useCases.find((u) => u.id === f.servedIds![0])!.status = "archived";
    f.servedIds!.push("UC-SUPPRIMEE");
    const r = buildPipelineReport(c, f, opts);
    expect(r.issues.map((i) => i.code)).toEqual(["still_on_front", "still_on_front"]);
  });

  it("site injoignable : aucune fiche n'est déclarée en ligne", () => {
    const r = buildPipelineReport(catalog(), { servedIds: null, pages: new Map() }, opts);
    expect(r.issues.map((i) => i.code)).toEqual(["front_unreachable"]);
    expect(r.items.some((i) => i.stage === "online")).toBe(false);
  });

  it("signale les blocages éditoriaux : preuve D, ligne rejetée", () => {
    const c = catalog();
    const f = healthy(c);
    const [a] = c.useCases.filter((u) => isPublic(u));
    Object.assign(a, { reference_type: "public", evidence_level: "D" });
    f.servedIds = f.servedIds!.filter((id) => id !== a.id);
    c.meta.rejected = [
      { sheet: "Use_cases", row: 7, id: "UC-X", issues: ["title : requis"] },
      { sheet: "Sources", row: -1, id: "SRC-X", issues: ["Fiche inconnue"] },
    ];
    const r = buildPipelineReport(c, f, opts);
    expect(r.issues.map((i) => i.code).sort()).toEqual(["hidden_level_d", "row_rejected"]);
    expect(r.rejected_linked_rows).toBe(1);
  });

  it("ouvre d'abord les pages demandées, dans la limite prévue", () => {
    const c = catalog();
    const last = selectPages(c, [], false).length === MAX_PAGE_CHECKS && c.useCases.filter((u) => isPublic(u)).find((u) => !selectPages(c, [], false).includes(u))!;
    expect(last).toBeTruthy();
    const picked = selectPages(c, [(last as { id: string }).id], false);
    expect(picked[0]).toBe(last);
    expect(picked).toHaveLength(MAX_PAGE_CHECKS);
  });

  it("reconnaît un titre échappé dans le HTML", () => {
    expect(pageHasTitle("<h1>L&#x27;IA &amp; la vente</h1>", "L'IA & la vente")).toBe(true);
    expect(pageHasTitle("<h1>Autre</h1>", "L'IA")).toBe(false);
  });
});
