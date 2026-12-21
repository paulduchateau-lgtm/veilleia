import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test.describe.configure({ mode: "serial" });

test("accès protégé : redirection, mauvais mot de passe, connexion", async ({ page }) => {
  await page.goto("/use-cases");
  await expect(page).toHaveURL(/\/login\?next=%2Fuse-cases/);
  await page.getByLabel("Mot de passe").fill("mauvais");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Mot de passe incorrect.")).toBeVisible();
  await login(page, "/use-cases");
  await expect(page).toHaveURL(/\/use-cases$/);
  await expect(page.getByRole("heading", { name: "Références documentées" })).toBeVisible();
});

test("accueil → suggestion → catalogue : résultats pertinents, requête absente de l'URL", async ({ page }) => {
  await login(page);
  await expect(page.getByRole("heading", { name: "Trouvez le bon cas d'usage IA." })).toBeVisible();
  await page.getByRole("button", { name: /centaines de commandes par mail/ }).click();
  await expect(page).toHaveURL(/\/use-cases$/);
  const first = page.locator("article h3").first();
  await expect(first).toContainText(/commande/i, { timeout: 20_000 });
  expect(page.url()).not.toContain("commande");
  await expect(page.getByLabel("Pourquoi ce résultat").first()).toBeVisible();
});

test("filtres combinables, partageables par URL, réinitialisables", async ({ page }) => {
  await login(page, "/use-cases");
  await page.getByRole("checkbox", { name: /Finance et comptabilité/ }).check();
  await page.getByRole("button", { name: /Taille d'entreprise/ }).click();
  await page.getByRole("checkbox", { name: /^PME/ }).check();
  await expect(page).toHaveURL(/business_function=finance/);
  await expect(page).toHaveURL(/company_size=pme/);
  const count = await page.locator("article").count();
  expect(count).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: /Finance et comptabilité/ })).toBeChecked();
  expect(await page.locator("article").count()).toBe(count);
  await page.getByRole("button", { name: "Réinitialiser", exact: false }).first().click();
  await expect(page).toHaveURL(/\/use-cases$/);
});

test("recherche par entreprise et par technologie", async ({ page }) => {
  await login(page, "/use-cases");
  const box = page.getByLabel("Recherche en langage naturel");
  await box.fill("Fonderies du Ried");
  await expect(page.locator("article h3").first()).toContainText("three-way match", { timeout: 20_000 });
  await box.fill("computer vision");
  await expect(page.locator("article h3").first()).toContainText(/visuel|défauts/i, { timeout: 20_000 });
});

test("fiche détaillée : sections A à J, preuve, sources, actions", async ({ page }) => {
  await login(page, "/use-cases/rapprochement-automatique-factures-commandes-et-receptions-three-way-match");
  for (const h of ["Synthèse exécutive", "Avant / après", "Solution déployée", "Valeur documentée", "Faisabilité", "Transposition chez un client", "Démonstrateur", "Opportunités de conseil", "Sources et niveau de preuve", "Cas similaires"]) {
    await expect(page.getByRole("heading", { name: h, exact: true })).toBeVisible();
  }
  await expect(page.getByText(/Preuve (forte|intermédiaire|limitée)/).first()).toBeVisible();
  await expect(page.getByText(/vérifiée le/).first()).toBeVisible();
  const src = page.locator("#sources a[href^='http']").first();
  await expect(src).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("button", { name: /Copier la synthèse avant-vente/ })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("header[data-site-header]")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Synthèse exécutive" })).toBeVisible();
});

test("brouillon et fiche archivée inaccessibles", async ({ page, request }) => {
  await login(page);
  const idx = await (await page.request.get("/api/search-index")).json();
  const ids: string[] = idx.docs.map((d: { id: string }) => d.id);
  for (const hidden of ["SYN-UC-023", "SYN-UC-025", "SYN-UC-027", "SYN-UC-032"]) expect(ids).not.toContain(hidden);
  const res = await page.goto("/use-cases/detection-des-notes-de-frais-atypiques-dans-un-groupe-d-ingenierie");
  expect(res?.status()).toBe(404);
  const r2 = await request.get("/api/search-index");
  expect(r2.status()).toBe(401); // contexte sans session
});

test("sélections : création, ajout, réordonnancement, retrait", async ({ page }) => {
  await login(page, "/use-cases/rapprochement-automatique-factures-commandes-et-receptions-three-way-match");
  await page.getByRole("button", { name: "Ajouter à une sélection" }).first().click();
  await page.getByPlaceholder(/RDV directeur/).fill("RDV DAF industrie");
  await page.getByRole("button", { name: "Créer la sélection" }).click();
  await page.goto("/use-cases/analyse-automatisee-des-ecarts-lors-de-la-cloture-mensuelle");
  await page.getByRole("button", { name: "Ajouter à une sélection" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: /RDV DAF industrie/ }).click();
  await page.goto("/collections");
  await expect(page.getByRole("heading", { name: "RDV DAF industrie" })).toBeVisible();
  const items = page.locator("ol > li");
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText("three-way");
  await items.nth(1).getByRole("button", { name: "Monter" }).click();
  await expect(items.first()).toContainText("écarts");
  await items.first().getByRole("button", { name: "Retirer de la sélection" }).click();
  await expect(items).toHaveCount(1);
  await expect(page.getByText(/ne sont pas synchronisées/)).toBeVisible();
});

test("démonstrateurs et veille", async ({ page }) => {
  await login(page, "/demos");
  await expect(page.locator("article").first()).toBeVisible();
  await page.goto("/editions");
  await page.locator("ol a").first().click();
  await expect(page.getByRole("heading", { name: "Nouvelles références" })).toBeVisible();
  const href = await page.getByRole("link", { name: /newsletter/i }).getAttribute("href");
  const nl = await page.request.get(href!);
  const html = await nl.text();
  expect(html).toContain("max-width:680px");
  expect(html).not.toMatch(/<script/i);
});

test("export SharePoint : CSV (Microsoft Lists) et JSON versionné", async ({ page }) => {
  await login(page);
  const csv = await page.request.get("/api/export?format=csv");
  const text = await csv.text();
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text.split("\r\n")[0].replace("\uFEFF", "")).toMatch(/^Title,id,slug/);
  const json = await (await page.request.get("/api/export?format=json&ids=SYN-UC-001,SYN-UC-032")).json();
  expect(json.schema_version).toBe("1.0");
  expect(json.use_cases.map((u: { id: string }) => u.id)).toEqual(["SYN-UC-001"]);
  expect(json.use_cases[0].sources.length).toBeGreaterThan(0);
});
