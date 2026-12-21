/**
 * Génère templates/ai-use-case-library.xlsx : modèle prêt à importer dans Google Sheets
 * (Fichier > Importer), avec onglets, en-têtes, listes déroulantes, instructions et taxonomie.
 *   npm run sheets:template            modèle vide
 *   npm run sheets:template -- --demo  modèle avec le jeu synthétique
 */
import ExcelJS from "exceljs";
import { mkdirSync } from "node:fs";
import { objectToRow, TABS, TAXONOMY_COLUMNS } from "../src/lib/sheets/columns";
import { DEFAULT_TAXONOMY } from "../src/lib/taxonomy";
import { loadSyntheticTables } from "../src/lib/data/synthetic";
import { INSTRUCTIONS, TAB_SPECS } from "./lib/sheet-spec";

async function main() {
  const demo = process.argv.includes("--demo");
  const wb = new ExcelJS.Workbook();
  const ins = wb.addWorksheet(TABS.instructions);
  INSTRUCTIONS.forEach((r) => ins.addRow(r));
  ins.getColumn(1).width = 130;
  ins.getRow(1).font = { bold: true, size: 14 };

  const syn = loadSyntheticTables(0);
  const demoRows: Record<string, { data: Record<string, unknown> }[]> = {
    [TABS.useCases]: syn.useCases, [TABS.sources]: syn.sources, [TABS.demos]: syn.demos, [TABS.editions]: syn.editions, [TABS.embeddings]: syn.embeddings,
  };

  for (const spec of TAB_SPECS) {
    const ws = wb.addWorksheet(spec.name, { views: [{ state: "frozen", ySplit: 1 }], state: spec.hidden ? "hidden" : "visible" });
    ws.addRow([...spec.columns]);
    ws.getRow(1).font = { bold: true };
    ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFEDE6" } };
    spec.columns.forEach((c, i) => (ws.getColumn(i + 1).width = Math.max(12, Math.min(48, (spec.widths?.[c] ?? 0) / 7 || c.length + 4))));
    const rows = spec.name === TABS.taxonomy ? DEFAULT_TAXONOMY.map((e) => ({ data: e as unknown as Record<string, unknown> })) : demo ? demoRows[spec.name] ?? [] : [];
    rows.forEach((r) => ws.addRow(objectToRow(spec.name === TABS.taxonomy ? TAXONOMY_COLUMNS : spec.columns, r.data)));
    const last = Math.max(500, rows.length + 200);
    spec.columns.forEach((c, i) => {
      const list = spec.lists[c];
      const col = ws.getColumn(i + 1);
      if (spec.textColumns.includes(c)) col.numFmt = "@";
      if (!list) return;
      const letter = col.letter;
      for (let r = 2; r <= last; r++) {
        ws.getCell(`${letter}${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [`"${list.join(",")}"`], showErrorMessage: true };
      }
    });
  }
  mkdirSync("templates", { recursive: true });
  const out = `templates/ai-use-case-library${demo ? "-demo" : ""}.xlsx`;
  await wb.xlsx.writeFile(out);
  console.log(`Écrit : ${out}`);
}
main();
