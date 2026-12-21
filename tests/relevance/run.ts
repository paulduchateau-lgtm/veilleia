/**
 * Évaluation de pertinence hors navigateur : même index, même modèle, même moteur que le Web Worker.
 * Usage : npm run test:relevance   (option --calibrate pour afficher la distribution des similarités)
 */
import { buildCatalog, isPublic } from "../../src/lib/data/build";
import { loadSyntheticTables } from "../../src/lib/data/synthetic";
import { indexTaxonomy } from "../../src/lib/taxonomy";
import { toSearchIndex } from "../../src/lib/data/search-docs";
import { createEngine, runSearch } from "../../src/lib/search/engine";
import { decodeVector, dot, E5_QUERY_PREFIX } from "../../src/lib/canonical";
import { embedPassages } from "../../scripts/lib/node-embedder";
import { NEVER_RETURNED, RELEVANCE_CASES } from "./queries";

async function main() {
  const calibrate = process.argv.includes("--calibrate");
  const cat = buildCatalog(loadSyntheticTables(0), "synthetic");
  const pub = { ...cat, useCases: cat.useCases.filter((u) => isPublic(u)), tax: indexTaxonomy(cat.taxonomy) };
  const index = toSearchIndex(pub);
  const engine = createEngine(index.docs);
  for (const d of index.docs) if (d.vector) engine.vectors.set(d.id, decodeVector(d.vector));
  const missingVec = index.docs.filter((d) => !d.vector).length;
  if (missingVec) throw new Error(`${missingVec} fiches sans embedding à jour : lancer npm run embed`);

  const qv = await embedPassages(RELEVANCE_CASES.map((c) => E5_QUERY_PREFIX + c.q));
  let pass = 0;
  let rr = 0;
  const failures: string[] = [];
  RELEVANCE_CASES.forEach((c, i) => {
    const k = c.k ?? 3;
    const res = runSearch(engine, { query: c.q, filters: {}, sort: "relevance" }, qv[i]);
    const ids = res.hits.map((h) => h.id);
    const firstRank = ids.findIndex((x) => c.top.includes(x));
    rr += firstRank >= 0 ? 1 / (firstRank + 1) : 0;
    const okTop = firstRank >= 0 && firstRank < k;
    const okAll = (c.all ?? []).every((x) => ids.includes(x));
    const okMax = c.maxResults ? ids.length <= c.maxResults : true;
    const okNever = !ids.some((x) => NEVER_RETURNED.includes(x));
    // Sans modèle : vérifie aussi le mode texte seul pour les requêtes qui doivent le supporter.
    let okText = true;
    if (c.textOnlyOk) {
      const t = runSearch(engine, { query: c.q, filters: {}, sort: "relevance" }, null).hits.map((h) => h.id);
      const r = t.findIndex((x) => c.top.includes(x));
      okText = r >= 0 && r < k;
    }
    const ok = okTop && okAll && okMax && okNever && okText;
    if (ok) pass++;
    else failures.push(`✗ « ${c.q} » → rang ${firstRank + 1 || "—"} (attendu ≤ ${k}) ; ${ids.length} résultats ; top5 ${ids.slice(0, 5).map((x) => x.slice(-3)).join(",")}${okAll ? "" : " ; rappel incomplet"}${okText ? "" : " ; échec mode texte"}`);
    console.log(`${ok ? "✓" : "✗"} ${String(ids.length).padStart(2)} rés. · rang ${String(firstRank + 1 || "—").padStart(2)} · ${c.q.slice(0, 70)}`);
    if (calibrate) {
      const sims = index.docs.map((d) => ({ id: d.id.slice(-3), s: dot(qv[i], engine.vectors.get(d.id)!) })).sort((a, b) => b.s - a.s);
      console.log("   ", sims.slice(0, 8).map((x) => `${x.id}:${x.s.toFixed(3)}`).join(" "), "… min", sims.at(-1)!.s.toFixed(3));
    }
  });
  console.log(`\nPertinence : ${pass}/${RELEVANCE_CASES.length} requêtes réussies · MRR ${(rr / RELEVANCE_CASES.length).toFixed(3)}`);
  failures.forEach((f) => console.log(f));
  if (pass < RELEVANCE_CASES.length) process.exitCode = 1;
}
main();
