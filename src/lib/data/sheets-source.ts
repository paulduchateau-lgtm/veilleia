/**
 * Adaptateur Google Sheets. Interface identique à l'adaptateur synthétique (RawTables) :
 * remplacer Google Sheets par PostgreSQL revient à écrire un troisième adaptateur.
 */
import type { GoogleCredentials } from "../env";
import { SheetsClient } from "../sheets/client";
import { rowsToObjects, TABS } from "../sheets/columns";
import type { RawTables } from "./build";

export async function loadSheetTables(creds: GoogleCredentials): Promise<RawTables> {
  const client = new SheetsClient(creds);
  const tabs = [TABS.useCases, TABS.sources, TABS.demos, TABS.editions, TABS.taxonomy, TABS.embeddings];
  const meta = await client.metadata();
  const existing = new Set(meta.sheets.map((s) => s.properties.title));
  const missing = [TABS.useCases, TABS.sources].filter((t) => !existing.has(t));
  if (missing.length) throw new Error(`Onglets manquants dans le Google Sheets : ${missing.join(", ")}`);

  const values = await client.batchGet(tabs.filter((t) => existing.has(t)));
  const get = (t: string) => rowsToObjects(values[t] ?? []);
  return {
    useCases: get(TABS.useCases),
    sources: get(TABS.sources),
    demos: get(TABS.demos),
    editions: get(TABS.editions),
    taxonomy: get(TABS.taxonomy),
    embeddings: get(TABS.embeddings),
  };
}
