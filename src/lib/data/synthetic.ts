/**
 * Adaptateur de données synthétiques : jeu de démonstration versionné dans `data/synthetic/`.
 * Utilisé quand Google Sheets n'est pas configuré (ou DATA_SOURCE=synthetic).
 * Toutes les fiches portent reference_type = "synthetic" et le suffixe « (fictif) ».
 */
import useCases from "../../../data/synthetic/use_cases.json";
import sources from "../../../data/synthetic/sources.json";
import demos from "../../../data/synthetic/demos.json";
import editions from "../../../data/synthetic/editions.json";
import embeddings from "../../../data/synthetic/embeddings.json";
import type { RawRecord, RawTables } from "./build";

const rows = (arr: unknown[]): RawRecord[] => arr.map((data, i) => ({ row: i + 2, data: data as Record<string, unknown> }));

export function loadSyntheticTables(scale = Number(process.env.SYNTHETIC_SCALE || 0)): RawTables {
  const emb = Object.entries(embeddings as Record<string, { hash: string; model: string; vector: string }>).map(
    ([id, e], i) => ({ row: i + 2, data: { id, ...e } }),
  );
  const tables: RawTables = {
    useCases: rows(useCases),
    sources: rows(sources),
    demos: rows(demos),
    editions: rows(editions),
    taxonomy: [],
    embeddings: emb,
  };
  return scale > tables.useCases.length ? scaleUp(tables, scale) : tables;
}

/**
 * Corpus de charge : duplique les fiches publiées (identifiants et slugs suffixés) pour tester
 * l'architecture à 1 000 fiches. Les copies n'ont pas d'embedding précalculé (encodage côté client).
 */
function scaleUp(t: RawTables, target: number): RawTables {
  const base = t.useCases.filter((r) => r.data.status === "published");
  const extra: RawRecord[] = [];
  let i = 0;
  while (t.useCases.length + extra.length < target) {
    const src = base[i % base.length].data;
    const n = Math.floor(i / base.length) + 2;
    extra.push({
      row: 10_000 + i,
      data: {
        ...src,
        id: `${src.id}-X${n}`,
        slug: `${src.slug}-x${n}`,
        title: `${src.title} (variante ${n})`,
        company: String(src.company).replace("(fictif)", `${n} (fictif)`),
        related_use_cases: [],
        edition_id: null,
      },
    });
    i++;
  }
  return { ...t, useCases: [...t.useCases, ...extra] };
}
