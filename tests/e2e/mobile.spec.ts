import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("mobile : catalogue lisible, filtres repliables, fiche consultable", async ({ page }) => {
  await login(page, "/use-cases");
  const filters = page.getByRole("button", { name: /^Filtres/ });
  await expect(filters).toBeVisible();
  await filters.click();
  await expect(page.getByRole("checkbox", { name: /Finance et comptabilité/ })).toBeVisible();
  const catalogOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(catalogOverflow).toBeLessThanOrEqual(1);
  await page.locator("article h3 a").first().click();
  await expect(page.getByRole("heading", { name: "Synthèse exécutive" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
