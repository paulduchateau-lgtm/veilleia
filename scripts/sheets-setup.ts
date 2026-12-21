/**
 * Crée ou complète la structure du Google Sheets : onglets, en-têtes, listes déroulantes,
 * formats texte, gel de la première ligne, onglet Instructions, taxonomie par défaut.
 * Idempotent : ne supprime rien, n'écrase pas les données existantes.
 *
 * Prérequis : GOOGLE_SHEETS_ID + identifiants du compte de service (voir docs/installation.md),
 * classeur partagé en « Éditeur » avec l'adresse du compte de service.
 */
import { env } from "../src/lib/env";
import { colLetter, SheetsClient } from "../src/lib/sheets/client";
import { TABS } from "../src/lib/sheets/columns";
import { DEFAULT_TAXONOMY } from "../src/lib/taxonomy";
import { objectToRow, TAXONOMY_COLUMNS } from "../src/lib/sheets/columns";
import { INSTRUCTIONS, TAB_SPECS } from "./lib/sheet-spec";

async function main() {
  if (!env.google) throw new Error("Identifiants Google absents : définir GOOGLE_SHEETS_ID et le compte de service dans .env.local");
  const client = new SheetsClient(env.google);
  let meta = await client.metadata();
  console.log(`Classeur : ${meta.properties.title}`);
  const existing = () => new Map(meta.sheets.map((s) => [s.properties.title, s.properties.sheetId]));

  const toCreate = [TABS.instructions, ...TAB_SPECS.map((t) => t.name)].filter((n) => !existing().has(n));
  await client.batchUpdate(toCreate.map((title) => ({ addSheet: { properties: { title } } })));
  if (toCreate.length) console.log(`Onglets créés : ${toCreate.join(", ")}`);
  meta = await client.metadata();
  const ids = existing();

  const values = await client.batchGet(TAB_SPECS.map((t) => t.name));
  const requests: unknown[] = [];
  const headerWrites: { range: string; values: string[][] }[] = [];

  for (const spec of TAB_SPECS) {
    const sheetId = ids.get(spec.name)!;
    const header = values[spec.name]?.[0] ?? [];
    if (!header.length) {
      headerWrites.push({ range: `'${spec.name}'!A1:${colLetter(spec.columns.length - 1)}1`, values: [[...spec.columns]] });
    } else {
      const missing = spec.columns.filter((c) => !header.includes(c));
      if (missing.length) {
        headerWrites.push({ range: `'${spec.name}'!${colLetter(header.length)}1:${colLetter(header.length + missing.length - 1)}1`, values: [missing] });
        console.log(`${spec.name} : colonnes ajoutées ${missing.join(", ")}`);
      }
    }
    const finalHeader = header.length ? [...header, ...spec.columns.filter((c) => !header.includes(c))] : [...spec.columns];
    requests.push(
      { updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: 1 }, hidden: !!spec.hidden }, fields: "gridProperties.frozenRowCount,hidden" } },
      { repeatCell: { range: { sheetId, startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true }, backgroundColor: { red: 0.94, green: 0.93, blue: 0.9 } } }, fields: "userEnteredFormat(textFormat,backgroundColor)" } },
    );
    finalHeader.forEach((col, i) => {
      const list = spec.lists[col];
      if (list) {
        requests.push({
          setDataValidation: {
            range: { sheetId, startRowIndex: 1, startColumnIndex: i, endColumnIndex: i + 1 },
            rule: { condition: { type: "ONE_OF_LIST", values: list.map((v) => ({ userEnteredValue: v })) }, strict: true, showCustomUi: true },
          },
        });
      }
      if (spec.textColumns.includes(col)) {
        requests.push({ repeatCell: { range: { sheetId, startRowIndex: 1, startColumnIndex: i, endColumnIndex: i + 1 }, cell: { userEnteredFormat: { numberFormat: { type: "TEXT" } } }, fields: "userEnteredFormat.numberFormat" } });
      }
      const w = spec.widths?.[col];
      if (w) requests.push({ updateDimensionProperties: { range: { sheetId, dimension: "COLUMNS", startIndex: i, endIndex: i + 1 }, properties: { pixelSize: w }, fields: "pixelSize" } });
    });
  }
  await client.updateRanges(headerWrites);
  await client.batchUpdate(requests);

  // Instructions (réécrites à chaque exécution) et taxonomie par défaut si vide.
  await client.updateRanges([{ range: `'${TABS.instructions}'!A1:A${INSTRUCTIONS.length}`, values: INSTRUCTIONS }]);
  const taxRows = values[TABS.taxonomy] ?? [];
  if (taxRows.length <= 1) {
    await client.append(TABS.taxonomy, DEFAULT_TAXONOMY.map((e) => objectToRow(TAXONOMY_COLUMNS, e as unknown as Record<string, unknown>)));
    console.log(`Taxonomie : ${DEFAULT_TAXONOMY.length} valeurs par défaut ajoutées`);
  }
  console.log("Structure à jour.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
