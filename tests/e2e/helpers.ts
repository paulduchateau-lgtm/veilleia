import { expect, type Page } from "@playwright/test";
import { E2E } from "../../playwright.config";

export async function login(page: Page, next = "/") {
  await page.goto(next);
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Mot de passe").fill(E2E.password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
