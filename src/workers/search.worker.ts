/// <reference lib="webworker" />
/**
 * Web Worker de recherche. Toute la recherche s'exécute ici, dans le navigateur :
 * - index textuel MiniSearch ;
 * - modèle d'embeddings local (Transformers.js, ONNX/WASM) pour la requête ;
 * - similarité cosinus contre les embeddings précalculés des fiches ;
 * - fusion RRF.
 * La requête saisie n'est jamais envoyée au réseau. Seuls transitent : l'index public des fiches
 * (/api/search-index) et, au premier usage, les fichiers du modèle (mis ensuite en cache).
 */
import { decodeVector, E5_PASSAGE_PREFIX, E5_QUERY_PREFIX, EMBEDDING_MODEL } from "../lib/canonical";
import { createEngine, type EngineState, runSearch } from "../lib/search/engine";
import type { SearchIndexPayload, SearchRequest, SemanticState } from "../lib/search/types";

declare const self: DedicatedWorkerGlobalScope;

export type WorkerIn =
  | { type: "init"; indexUrl: string; semantic: boolean; modelHost: string | null; wasmPath: string }
  | { type: "search"; reqId: number; request: SearchRequest };

export type WorkerOut =
  | { type: "ready"; count: number }
  | { type: "semantic"; state: SemanticState }
  | { type: "result"; reqId: number; response: import("../lib/search/types").SearchResponse }
  | { type: "error"; message: string };

const post = (m: WorkerOut) => self.postMessage(m);

let engine: EngineState | null = null;
type Extractor = (texts: string[], opts: { pooling: "mean"; normalize: boolean }) => Promise<{ data: Float32Array; dims: number[] }>;
let extractor: Extractor | null = null;
let semanticReady = false;
const queryCache = new Map<string, Float32Array>(); // mémoire uniquement, jamais persisté

// --- Cache IndexedDB des vecteurs de fiches calculés localement (clé : modèle + hash du contenu) ---
const DB_NAME = "aucl-vectors";
function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("v");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
function idbGet(db: IDBDatabase, key: string): Promise<Float32Array | null> {
  return new Promise((resolve) => {
    const r = db.transaction("v").objectStore("v").get(key);
    r.onsuccess = () => resolve(r.result ? new Float32Array(r.result as ArrayBuffer) : null);
    r.onerror = () => resolve(null);
  });
}
function idbPut(db: IDBDatabase, key: string, v: Float32Array) {
  try {
    db.transaction("v", "readwrite").objectStore("v").put(v.buffer.slice(0), key);
  } catch {
    /* cache facultatif */
  }
}

async function embed(texts: string[]): Promise<Float32Array[]> {
  const out = await extractor!(texts, { pooling: "mean", normalize: true });
  const dim = out.dims[out.dims.length - 1];
  return texts.map((_, i) => out.data.slice(i * dim, (i + 1) * dim));
}

async function loadSemantic(msg: Extract<WorkerIn, { type: "init" }>) {
  try {
    post({ type: "semantic", state: { status: "loading", progress: 0 } });
    const { pipeline, env } = await import("@huggingface/transformers");
    env.backends.onnx.wasm!.wasmPaths = msg.wasmPath;
    env.useBrowserCache = true;
    if (msg.modelHost) {
      // Modèle auto-hébergé (même origine ou hôte interne).
      env.allowRemoteModels = true;
      env.remoteHost = msg.modelHost;
    }
    env.allowLocalModels = false;

    const files = new Map<string, { loaded: number; total: number }>();
    let last = 0;
    const pipe = await pipeline("feature-extraction", EMBEDDING_MODEL, {
      dtype: "q8",
      device: "wasm",
      progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (p.status === "progress" && p.file && p.total) {
          files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
          let l = 0;
          let t = 0;
          files.forEach((f) => ((l += f.loaded), (t += f.total)));
          const pct = Math.round((l / t) * 100);
          if (pct !== last) {
            last = pct;
            post({ type: "semantic", state: { status: "loading", progress: pct } });
          }
        }
      },
    });
    extractor = pipe as unknown as Extractor;

    // Vecteurs des fiches : précalculés si à jour, sinon cache local, sinon encodage local.
    const db = await openDb();
    const missing: { id: string; text: string; key: string }[] = [];
    for (const d of engine!.docs) {
      if (d.vector) {
        engine!.vectors.set(d.id, decodeVector(d.vector));
        continue;
      }
      const key = `${EMBEDDING_MODEL}:${d.hash}`;
      const cached = db ? await idbGet(db, key) : null;
      if (cached) engine!.vectors.set(d.id, cached);
      else missing.push({ id: d.id, text: E5_PASSAGE_PREFIX + d.canonical, key });
    }
    for (let i = 0; i < missing.length; i += 8) {
      post({ type: "semantic", state: { status: "indexing", done: i, total: missing.length } });
      const batch = missing.slice(i, i + 8);
      const vecs = await embed(batch.map((b) => b.text));
      batch.forEach((b, j) => {
        engine!.vectors.set(b.id, vecs[j]);
        if (db) idbPut(db, b.key, vecs[j]);
      });
    }
    semanticReady = true;
    post({ type: "semantic", state: { status: "ready" } });
  } catch (e) {
    semanticReady = false;
    post({
      type: "semantic",
      state: { status: "unavailable", reason: e instanceof Error ? e.message.slice(0, 200) : "Erreur inconnue" },
    });
  }
}

async function queryVector(q: string): Promise<Float32Array | null> {
  if (!semanticReady || !extractor) return null;
  const key = q.trim().toLowerCase();
  const hit = queryCache.get(key);
  if (hit) return hit;
  try {
    const [v] = await embed([E5_QUERY_PREFIX + q.trim()]);
    if (queryCache.size > 50) queryCache.delete(queryCache.keys().next().value!);
    queryCache.set(key, v);
    return v;
  } catch {
    return null;
  }
}

self.onmessage = async (ev: MessageEvent<WorkerIn>) => {
  const msg = ev.data;
  try {
    if (msg.type === "init") {
      const res = await fetch(msg.indexUrl, { credentials: "same-origin" });
      if (!res.ok) throw new Error(`Index indisponible (${res.status})`);
      const payload = (await res.json()) as SearchIndexPayload;
      engine = createEngine(payload.docs);
      post({ type: "ready", count: payload.docs.length });
      if (msg.semantic) void loadSemantic(msg);
      else post({ type: "semantic", state: { status: "disabled" } });
      return;
    }
    if (msg.type === "search") {
      if (!engine) throw new Error("Index non chargé");
      const qv = msg.request.query.trim() ? await queryVector(msg.request.query) : null;
      post({ type: "result", reqId: msg.reqId, response: runSearch(engine, msg.request, qv) });
    }
  } catch (e) {
    post({ type: "error", message: e instanceof Error ? e.message : "Erreur de recherche" });
  }
};
