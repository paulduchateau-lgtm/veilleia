import { expect, test } from "@playwright/test";
import { login } from "./helpers";

/**
 * Critère d'acceptation : aucune requête de recherche n'est transmise à un serveur.
 * On saisit une requête contenant un marqueur unique, on attend la recherche hybride (modèle local
 * chargé), puis on vérifie qu'aucune requête réseau (URL, en-têtes, corps) ne contient ce marqueur.
 */
test("la requête de recherche ne quitte jamais le navigateur", async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  const probe = "zqxprobe";
  const query = `${probe} commandes reçues par mail à ressaisir`;
  const leaks: string[] = [];
  const hosts = new Set<string>();
  page.on("request", (req) => {
    hosts.add(new URL(req.url()).host);
    const blob = `${req.url()} ${JSON.stringify(req.headers())} ${req.postData() ?? ""}`;
    if (blob.toLowerCase().includes(probe) || blob.includes(encodeURIComponent("commandes reçues"))) leaks.push(req.url());
  });
  page.on("websocket", (ws) => ws.on("framesent", (f) => String(f.payload).includes(probe) && leaks.push(`ws:${ws.url()}`)));

  await login(page, "/use-cases");
  await page.getByLabel("Recherche en langage naturel").fill(query);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Recherche sémantique locale active")).toBeVisible({ timeout: 200_000 });
  await expect(page.getByText(/recherche hybride/)).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("article h3").first()).toContainText(/commande/i);

  expect(leaks, `Requêtes contenant la saisie : ${leaks.join(", ")}`).toEqual([]);
  expect(page.url()).not.toContain(probe);
  const self = new URL(baseURL!).host;
  const allowed = [new RegExp(`^${self.replace(/[.]/g, "\\.")}$`), /huggingface\.co$/, /\.hf\.co$/];
  for (const h of hosts) expect(allowed.some((re) => re.test(h)), `hôte inattendu : ${h}`).toBe(true);
  // Pas de stockage de la requête.
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain(probe);
});
