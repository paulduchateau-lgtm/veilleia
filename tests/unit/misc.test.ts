import { describe, expect, it } from "vitest";
import { bearerMatches, createSessionValue, verifySessionValue } from "@/lib/auth/session";
import { csvCell, exportCsv } from "@/lib/export";
import { renderNewsletter } from "@/lib/newsletter";
import { buildCatalog, isPublic } from "@/lib/data/build";
import { loadSyntheticTables } from "@/lib/data/synthetic";
import { indexTaxonomy } from "@/lib/taxonomy";
import { rateLimit } from "@/lib/rate-limit";

const cat = buildCatalog(loadSyntheticTables(0), "synthetic");
const pub = cat.useCases.filter((u) => isPublic(u));

describe("session et secrets", () => {
  const secret = "s".repeat(32);
  it("valide une session signée et refuse une altération ou une expiration", () => {
    const v = createSessionValue(secret);
    expect(verifySessionValue(v, secret)).toBe(true);
    expect(verifySessionValue(v.replace(/.$/, "x"), secret)).toBe(false);
    expect(verifySessionValue(v, "autre-secret-autre-secret-123456")).toBe(false);
    expect(verifySessionValue(v, secret, Date.now() + 13 * 3600 * 1000)).toBe(false);
  });
  it("compare les jetons Bearer et refuse les secrets trop courts", () => {
    expect(bearerMatches(`Bearer ${secret}`, secret)).toBe(true);
    expect(bearerMatches(`Bearer ${secret}x`, secret)).toBe(false);
    expect(bearerMatches(null, secret)).toBe(false);
    expect(bearerMatches("Bearer court", "court")).toBe(false);
  });
  it("limite le débit", () => {
    const k = `t-${Math.random()}`;
    expect([1, 2, 3].map(() => rateLimit(k, 2, 1000))).toEqual([true, true, false]);
  });
});

describe("exports SharePoint", () => {
  it("CSV : BOM UTF-8, colonne Title en tête, échappement et neutralisation des formules", () => {
    const csv = exportCsv(pub.slice(0, 3), { tax: indexTaxonomy(cat.taxonomy), sources: cat.sources, siteUrl: "https://x" });
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).split("\r\n")[0].startsWith("Title,id,slug")).toBe(true);
    expect(csv.split("\r\n").filter(Boolean)).toHaveLength(4);
    expect(csvCell('a "b", c')).toBe('"a ""b"", c"');
    expect(csvCell("=HYPERLINK()")).toBe("'=HYPERLINK()");
  });
});

describe("newsletter", () => {
  const e = cat.editions[0];
  const html = renderNewsletter({ edition: e, useCases: pub, demos: cat.demos, siteUrl: "https://lib.example" });
  it("est autonome et compatible e-mail", () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/<img/i);
    expect(html).toContain('max-width:680px');
    expect(html).toContain("https://lib.example/use-cases/");
  });
  it("limite à 5 références", () => {
    expect((html.match(/Lire la fiche/g) ?? []).length).toBeLessThanOrEqual(5);
  });
});
