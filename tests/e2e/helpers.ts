import { expect, type Cookie, type Page } from "@playwright/test";
import { E2E } from "../../playwright.config";

/** Session réutilisée d'un test à l'autre : le site limite les connexions à 10 par minute. */
let session: Cookie[] | null = null;

export async function login(page: Page, next = "/") {
  if (session) {
    await page.context().addCookies(session);
    await page.goto(next);
    await expect(page).not.toHaveURL(/\/login/);
    return;
  }
  await page.goto(next);
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Mot de passe").fill(E2E.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  session = await page.context().cookies();
}
