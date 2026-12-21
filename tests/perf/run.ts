/**
 * Test de charge : corpus synthétique de 1 000 fiches (SYNTHETIC_SCALE).
 * Mesure le poids de l'index public, la construction de l'index texte, et la latence de recherche
 * (texte + cosinus sur 1 000 vecteurs + fusion), hors encodage de la requête (mesuré à part).
 */
import { buildCatalog, isPublic } from "../../src/lib/data/build";
import { loadSyntheticTables } from "../../src/lib/data/synthetic";
import { toSearchIndex } from "../../src/lib/data/search-docs";
import { indexTaxonomy } from "../../src/lib/taxonomy";
import { createEngine, runSearch } from "../../src/lib/search/engine";
import { decodeVector, E5_QUERY_PREFIX, EMBEDDING_DIM } from "../../src/lib/canonical";
import { embedPassages } from "../../scripts/lib/node-embedder";
import { gzipSync } from "node:zlib";
import { RELEVANCE_CASES } from "../relevance/queries";

async function main() {
const N = Number(process.argv[2] || 1000);
const cat = buildCatalog(loadSyntheticTables(N), "synthetic");
const pub = { ...cat, useCases: cat.useCases.filter((u) => isPublic(u)), tax: indexTaxonomy(cat.taxonomy) };
const index = toSearchIndex(pub);
const json = JSON.stringify(index);
console.log(`Fiches publiées : ${index.docs.length}`);
console.log(`Index public : ${(json.length / 1e6).toFixed(2)} Mo brut, ${(gzipSync(json).length / 1e6).toFixed(2)} Mo gzip (vecteurs précalculés pour ${index.docs.filter((d) => d.vector).length} fiches)`);

let t = performance.now();
const engine = createEngine(index.docs);
console.log(`Construction index texte : ${(performance.now() - t).toFixed(0)} ms`);
// Vecteurs : réels si disponibles, sinon copie d'un vecteur réel (même coût de calcul).
const sample = index.docs.find((d) => d.vector)!;
for (const d of index.docs) engine.vectors.set(d.id, decodeVector(d.vector ?? sample.vector!));
const fullJson = JSON.stringify({ ...index, docs: index.docs.map((d) => ({ ...d, vector: d.vector ?? sample.vector })) });
console.log(`Index avec tous les vecteurs : ${(fullJson.length / 1e6).toFixed(2)} Mo brut, ${(gzipSync(fullJson).length / 1e6).toFixed(2)} Mo gzip (dim ${EMBEDDING_DIM})`);

const qs = RELEVANCE_CASES.map((c) => c.q);
const t0 = performance.now();
const qv = await embedPassages(qs.map((q) => E5_QUERY_PREFIX + q), 1);
console.log(`Encodage d'une requête (Node, q8) : ${((performance.now() - t0) / qs.length).toFixed(0)} ms en moyenne`);

const times: number[] = [];
for (let r = 0; r < 5; r++)
  qs.forEach((q, i) => {
    t = performance.now();
    runSearch(engine, { query: q, filters: {}, sort: "relevance" }, qv[i]);
    times.push(performance.now() - t);
  });
times.sort((a, b) => a - b);
const p = (x: number) => times[Math.floor(times.length * x)].toFixed(1);
console.log(`Recherche hybride sur ${index.docs.length} fiches : médiane ${p(0.5)} ms, p95 ${p(0.95)} ms, max ${times.at(-1)!.toFixed(1)} ms`);
}
main();
