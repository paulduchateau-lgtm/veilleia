/**
 * Données de démonstration dans Google Sheets.
 *   npm run sheets:seed            ajoute les fiches synthétiques absentes (idempotent)
 *   npm run sheets:purge -- --yes  supprime toutes les lignes synthétiques (reference_type = synthetic,
 *                                  et sources / démonstrateurs / éditions / embeddings rattachés)
 */
import { env } from "../src/lib/env";
import { SheetsClient } from "../src/lib/sheets/client";
import { objectToRow, TABS } from "../src/lib/sheets/columns";
import { loadSyntheticTables } from "../src/lib/data/synthetic";

async function main() {
  const mode = process.argv[2];
  if (!env.google) throw new Error("Identifiants Google absents (.env.local)");
  const client = new SheetsClient(env.google);
  const tabs = [TABS.useCases, TABS.sources, TABS.demos, TABS.editions, TABS.embeddings];
  const values = await client.batchGet(tabs);
  const syn = loadSyntheticTables(0);

  if (mode === "seed") {
    const plan: [string, { data: Record<string, unknown> }[]][] = [
      [TABS.useCases, syn.useCases], [TABS.sources, syn.sources], [TABS.demos, syn.demos], [TABS.editions, syn.editions], [TABS.embeddings, syn.embeddings],
    ];
    for (const [tab, rows] of plan) {
      const header = values[tab]?.[0];
      if (!header?.length) throw new Error(`En-têtes absents dans ${tab} : lancer npm run sheets:setup`);
      const present = new Set((values[tab] ?? []).slice(1).map((r) => r[header.indexOf("id")]));
      const add = rows.filter((r) => !present.has(String(r.data.id)));
      await client.append(tab, add.map((r) => objectToRow(header, r.data)));
      console.log(`${tab} : ${add.length} lignes ajoutées`);
    }
    return;
  }

  if (mode === "purge") {
    if (!process.argv.includes("--yes")) throw new Error("Suppression définitive : relancer avec --yes pour confirmer.");
    const meta = await client.metadata();
    const sheetId = new Map(meta.sheets.map((s) => [s.properties.title, s.properties.sheetId]));
    const ucHeader = values[TABS.useCases][0];
    const synIds = new Set(
      values[TABS.useCases].slice(1).filter((r) => r[ucHeader.indexOf("reference_type")] === "synthetic").map((r) => r[ucHeader.indexOf("id")]),
    );
    const synEditions = new Set(syn.editions.map((e) => String(e.data.id)));
    const requests: unknown[] = [];
    for (const tab of tabs) {
      const rows = values[tab] ?? [];
      const h = rows[0] ?? [];
      const key = tab === TABS.sources || tab === TABS.demos ? "use_case_id" : "id";
      const toDelete = rows
        .map((r, i) => ({ r, i }))
        .slice(1)
        .filter(({ r }) => (tab === TABS.editions ? synEditions.has(r[h.indexOf("id")]) : synIds.has(r[h.indexOf(key)])))
        .map(({ i }) => i)
        .sort((a, b) => b - a); // de bas en haut pour garder les index valides
      for (const i of toDelete) requests.push({ deleteDimension: { range: { sheetId: sheetId.get(tab), dimension: "ROWS", startIndex: i, endIndex: i + 1 } } });
      console.log(`${tab} : ${toDelete.length} lignes synthétiques supprimées`);
    }
    await client.batchUpdate(requests);
    return;
  }
  throw new Error("Usage : tsx scripts/sheets-demo-data.ts seed|purge [--yes]");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
