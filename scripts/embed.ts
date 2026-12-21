/**
 * Précalcul incrémental des embeddings des fiches (modèle local, aucun appel à un fournisseur IA).
 * - Source synthétique : écrit data/synthetic/embeddings.json
 * - Source Google Sheets : met à jour l'onglet technique `_embeddings`
 * Seules les fiches dont le hash du texte canonique a changé sont ré-encodées.
 *
 * Usage : npm run embed            (source déduite de l'environnement)
 *         npm run embed -- --force (ré-encode tout)
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildCatalog, planEmbeddings } from "../src/lib/data/build";
import { loadSyntheticTables } from "../src/lib/data/synthetic";
import { loadSheetTables } from "../src/lib/data/sheets-source";
import { env } from "../src/lib/env";
import { E5_PASSAGE_PREFIX, EMBEDDING_MODEL, encodeVector } from "../src/lib/canonical";
import { SheetsClient, colLetter } from "../src/lib/sheets/client";
import { EMBEDDING_COLUMNS, TABS } from "../src/lib/sheets/columns";
import { embedPassages } from "./lib/node-embedder";

async function main() {
  const force = process.argv.includes("--force");
  const useSheets = env.dataSource === "google_sheets" && env.google;
  const raw = useSheets ? await loadSheetTables(env.google!) : loadSyntheticTables(0);
  const catalog = buildCatalog(raw, useSheets ? "google_sheets" : "synthetic");
  if (force) catalog.embeddings = {};
  const plan = planEmbeddings(catalog);
  console.log(`Source : ${useSheets ? "Google Sheets" : "synthétique"} · à jour : ${plan.upToDate.length} · à encoder : ${plan.toEncode.length}`);
  if (!plan.toEncode.length) return;

  const t0 = Date.now();
  const vectors = await embedPassages(plan.toEncode.map((p) => E5_PASSAGE_PREFIX + p.text));
  console.log(`Encodage : ${plan.toEncode.length} fiches en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const now = new Date().toISOString().slice(0, 10);

  if (!useSheets) {
    const file = join(process.cwd(), "data/synthetic/embeddings.json");
    const existing = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    const next: Record<string, unknown> = force ? {} : { ...existing };
    plan.toEncode.forEach((p, i) => (next[p.id] = { hash: p.hash, model: EMBEDDING_MODEL, vector: encodeVector(vectors[i]) }));
    const keep = new Set(catalog.useCases.map((u) => u.id));
    for (const k of Object.keys(next)) if (!keep.has(k)) delete next[k];
    writeFileSync(file, JSON.stringify(next, null, 1) + "\n");
    console.log(`Écrit : ${file}`);
    return;
  }

  const client = new SheetsClient(env.google!);
  const values = await client.batchGet([TABS.embeddings]);
  const rows = values[TABS.embeddings] ?? [];
  const header = rows[0] ?? [...EMBEDDING_COLUMNS];
  const rowOf = new Map<string, number>();
  rows.slice(1).forEach((r, i) => r[0] && rowOf.set(r[0], i + 2));
  const updates: { range: string; values: string[][] }[] = [];
  const appends: string[][] = [];
  plan.toEncode.forEach((p, i) => {
    const row = [p.id, p.hash, EMBEDDING_MODEL, encodeVector(vectors[i]), now];
    const at = rowOf.get(p.id);
    if (at) updates.push({ range: `'${TABS.embeddings}'!A${at}:${colLetter(header.length - 1)}${at}`, values: [row] });
    else appends.push(row);
  });
  await client.updateRanges(updates);
  await client.append(TABS.embeddings, appends);
  console.log(`Google Sheets : ${updates.length} mises à jour, ${appends.length} ajouts dans ${TABS.embeddings}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
