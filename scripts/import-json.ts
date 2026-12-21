/**
 * Import d'un JSON de veille en ligne de commande (même validation et mêmes garde-fous que /api/ingest).
 *   npm run import -- chemin/vers/veille.json            → écrit dans Google Sheets
 *   npm run import -- chemin/vers/veille.json --dry-run  → affiche le rapport sans écrire
 *   npm run import -- veille.json --remote https://site  → passe par l'API (INGEST_SECRET requis)
 */
import { readFileSync } from "node:fs";
import { env } from "../src/lib/env";
import { ingestPayloadSchema } from "../src/lib/ingest/schema";
import { planIngest } from "../src/lib/ingest/plan";
import { applyPlan } from "../src/lib/ingest/apply";
import { loadSheetTables } from "../src/lib/data/sheets-source";
import { loadSyntheticTables } from "../src/lib/data/synthetic";

async function main() {
  const [file, ...flags] = process.argv.slice(2);
  if (!file) throw new Error("Usage : npm run import -- <fichier.json> [--dry-run] [--remote <url>]");
  const raw = readFileSync(file, "utf8");
  const remoteIdx = flags.indexOf("--remote");
  if (remoteIdx >= 0) {
    const base = flags[remoteIdx + 1];
    if (!env.ingestSecret) throw new Error("INGEST_SECRET absent de l'environnement");
    const body = flags.includes("--dry-run") ? JSON.stringify({ ...JSON.parse(raw), dry_run: true }) : raw;
    const res = await fetch(`${base.replace(/\/$/, "")}/api/ingest`, { method: "POST", headers: { authorization: `Bearer ${env.ingestSecret}`, "content-type": "application/json" }, body });
    console.log(res.status, JSON.stringify(await res.json(), null, 2));
    return;
  }
  const parsed = ingestPayloadSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) {
    console.error("JSON non conforme :");
    parsed.error.issues.forEach((i) => console.error(` - ${i.path.join(".")} : ${i.message}`));
    process.exit(2);
  }
  const dry = flags.includes("--dry-run") || parsed.data.dry_run || !env.google;
  const tables = env.google ? await loadSheetTables(env.google) : loadSyntheticTables(0);
  const plan = planIngest(parsed.data, tables);
  plan.report.mode = dry ? (env.google ? "dry_run" : "dry_run_no_sheets") : "applied";
  if (!dry) await applyPlan(plan, env.google!);
  console.log(JSON.stringify(plan.report, null, 2));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
