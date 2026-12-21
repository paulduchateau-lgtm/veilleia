/** Encodeur Node (Transformers.js + onnxruntime-node), même modèle et même quantification que le navigateur. */
import { EMBEDDING_MODEL } from "../../src/lib/canonical";

type Extractor = (t: string[], o: { pooling: "mean"; normalize: boolean }) => Promise<{ data: Float32Array; dims: number[] }>;
let extractor: Extractor | null = null;

async function get(): Promise<Extractor> {
  if (extractor) return extractor;
  const { pipeline, env } = await import("@huggingface/transformers");
  env.cacheDir = ".cache/transformers";
  extractor = (await pipeline("feature-extraction", EMBEDDING_MODEL, { dtype: "q8" })) as unknown as Extractor;
  return extractor;
}

export async function embedPassages(texts: string[], batch = 8): Promise<Float32Array[]> {
  const ex = await get();
  const out: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += batch) {
    const slice = texts.slice(i, i + batch);
    const r = await ex(slice, { pooling: "mean", normalize: true });
    const dim = r.dims[r.dims.length - 1];
    slice.forEach((_, j) => out.push(r.data.slice(j * dim, (j + 1) * dim)));
  }
  return out;
}
