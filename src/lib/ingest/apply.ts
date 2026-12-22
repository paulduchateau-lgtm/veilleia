/** Application d'un plan d'ingestion dans Google Sheets (lignes ajoutées ou mises à jour). */
import type { GoogleCredentials } from "../env";
import { colLetter, SheetsClient } from "../sheets/client";
import { objectToRow, TABS } from "../sheets/columns";
import type { IngestPlan } from "./plan";

export async function applyPlan(plan: IngestPlan, creds: GoogleCredentials) {
  const client = new SheetsClient(creds);
  const values = await client.batchGet([TABS.useCases, TABS.sources, TABS.demos, TABS.editions]);
  const header = (t: string) => (values[t]?.[0] ?? []).map((x) => x.trim());
  const hUC = header(TABS.useCases);
  const hSrc = header(TABS.sources);
  const hDemo = header(TABS.demos);
  const hEd = header(TABS.editions);
  if (!hUC.length || !hSrc.length) throw new Error("En-têtes Google Sheets introuvables : lancer npm run sheets:setup");

  const row = (h: string[], o: unknown) => objectToRow(h, o as Record<string, unknown>);
  const updates = plan.updateUseCases.map(({ row: r, uc }) => ({
    range: `'${TABS.useCases}'!A${r}:${colLetter(hUC.length - 1)}${r}`,
    values: [row(hUC, uc)],
  }));
  if (plan.edition?.row) {
    updates.push({
      range: `'${TABS.editions}'!A${plan.edition.row}:${colLetter(hEd.length - 1)}${plan.edition.row}`,
      values: [row(hEd, plan.edition.edition)],
    });
  }
  await client.updateRanges(updates);
  // Sources d'abord : une fiche publiée ne doit pas apparaître sans ses sources si une écriture échoue.
  await client.append(TABS.sources, plan.insertSources.map((s) => row(hSrc, s)));
  await client.append(TABS.useCases, plan.insertUseCases.map((u) => row(hUC, u)));
  if (hDemo.length) await client.append(TABS.demos, plan.insertDemos.map((d) => row(hDemo, d)));
  if (plan.edition && !plan.edition.row && hEd.length) await client.append(TABS.editions, [row(hEd, plan.edition.edition)]);
}
