import { defineConfig, devices } from "@playwright/test";

/** Valeurs de test uniquement (serveur local éphémère). */
/** Contre un déploiement : E2E_BASE_URL + E2E_PASSWORD / E2E_INGEST_SECRET / E2E_SYNC_SECRET. */
const remote = process.env.E2E_BASE_URL;
export const E2E = {
  password: process.env.E2E_PASSWORD ?? "e2e-password-not-a-secret",
  ingest: process.env.E2E_INGEST_SECRET ?? "e2e-ingest-secret-0123456789abcdef",
  sync: process.env.E2E_SYNC_SECRET ?? "e2e-sync-secret-0123456789abcdef",
  port: 3218,
};

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  fullyParallel: false,
  retries: 0,
  use: { baseURL: remote ?? `http://localhost:${E2E.port}`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1360, height: 900 } }, testIgnore: /mobile\.spec\.ts/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: remote ? undefined : {
    command: `npx next build && npx next start -p ${E2E.port}`,
    url: `http://localhost:${E2E.port}/api/health`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      ACCESS_MODE: "password",
      SITE_PASSWORD: E2E.password,
      SESSION_SECRET: "e2e-session-secret-0123456789abcdef",
      INGEST_SECRET: E2E.ingest,
      SYNC_SECRET: E2E.sync,
      DATA_SOURCE: "synthetic",
      NEXT_PUBLIC_SITE_URL: `http://localhost:${E2E.port}`,
    },
  },
});
