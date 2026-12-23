import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { E2E } from "../../playwright.config";

const example = readFileSync("docs/examples/ingest-example.json", "utf8");

test("ingestion : refuse sans authentification ou avec un mauvais secret", async ({ request }) => {
  expect((await request.post("/api/ingest", { data: example })).status()).toBe(401);
  expect((await request.post("/api/ingest", { data: example, headers: { authorization: "Bearer mauvais-secret-mauvais-secret" } })).status()).toBe(401);
});

test("ingestion : valide, rapport détaillé, rejet des contenus internes", async ({ request }) => {
  const auth = { authorization: `Bearer ${E2E.ingest}` };
  // Toujours en simulation : le test peut viser la production branchée sur Google Sheets sans y écrire.
  const dry = { ...JSON.parse(example), dry_run: true };
  const ok = await request.post("/api/ingest", { data: dry, headers: auth });
  expect(ok.status()).toBe(200);
  const r = await ok.json();
  expect(["dry_run", "dry_run_no_sheets"]).toContain(r.mode);
  expect(r.inserted).toHaveLength(1);

  const bad = { ...JSON.parse(example), dry_run: true };
  bad.use_cases[0].sources[0].source_url = "https://contoso.sharepoint.com/sites/x/doc.pdf";
  bad.use_cases[0].notes = undefined;
  const r2 = await (await request.post("/api/ingest", { data: bad, headers: auth })).json();
  expect(r2.rejected[0].reasons.join(" ")).toMatch(/non public/);

  const invalid = await request.post("/api/ingest", { data: { schema_version: "1.0", use_cases: [{ title: "x" }] }, headers: auth });
  expect(invalid.status()).toBe(422);
});

test("ingestion : taille maximale", async ({ request }) => {
  const big = JSON.stringify({ schema_version: "1.0", use_cases: [], pad: "x".repeat(1_100_000) });
  const r = await request.post("/api/ingest", { data: big, headers: { authorization: `Bearer ${E2E.ingest}`, "content-type": "application/json" } });
  expect(r.status()).toBe(413);
});

test("synchronisation : protégée, puis exécutée", async ({ request }) => {
  expect((await request.post("/api/sync")).status()).toBe(401);
  const r = await request.post("/api/sync", { headers: { authorization: `Bearer ${E2E.sync}` } });
  expect(r.status()).toBe(200);
  const body = await r.json();
  expect(body.status).toBe("ok");
  // 28 fiches dans le jeu synthétique local ; en distant, le contenu du vrai classeur varie.
  if (process.env.E2E_BASE_URL) expect(body.published).toBeGreaterThan(0);
  else expect(body.published).toBe(28);
});

test("contrôle de publication : protégé, compare le classeur au site servi", async ({ request }) => {
  expect((await request.get("/api/pipeline")).status()).toBe(401);
  const r = await request.get("/api/pipeline", { headers: { authorization: `Bearer ${E2E.sync}` } });
  expect(r.status()).toBe(200);
  const body = await r.json();
  expect(body.counts.served).toBe(body.counts.expected_online);
  expect(body.counts.pages_checked).toBeGreaterThan(0);
  expect(body.issues.filter((i: { fix: string }) => i.fix === "sync")).toEqual([]);
});

test("en-têtes de sécurité et absence de secret dans le bundle client", async ({ request, page }) => {
  const res = await request.get("/login");
  const csp = res.headers()["content-security-policy"];
  expect(csp).toContain("connect-src 'self'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(res.headers()["referrer-policy"]).toBe("no-referrer");
  await page.goto("/login");
  const scripts = await page.locator("script[src]").evaluateAll((s) => s.map((x) => (x as HTMLScriptElement).src));
  for (const src of scripts) {
    const js = await (await request.get(src)).text();
    for (const secret of [E2E.password, E2E.ingest, E2E.sync, "e2e-session-secret", "PRIVATE KEY"]) expect(js).not.toContain(secret);
  }
});
