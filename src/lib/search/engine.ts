/**
 * Moteur de recherche hybride (module pur) : texte (MiniSearch) + sémantique (cosinus) + filtres,
 * fusion par Reciprocal Rank Fusion, puis léger départage par niveau de preuve.
 */
import type MiniSearch from "minisearch";
import { dot } from "../canonical";
import { buildTextIndex, textReasons, textSearch } from "./text";
import { matchesFilters } from "./filters";
import type { SearchDoc, SearchHit, SearchRequest, SearchResponse } from "./types";

export { matchesFilters };

export const RRF_K = 60;
/**
 * Fenêtre sémantique adaptative : les similarités E5 sont tassées (≈0,78-0,88). On garde les fiches
 * dont le score est proche du meilleur, relativement à l'écart entre le meilleur score et la médiane.
 */
export const SEMANTIC_WINDOW_RATIO = 0.4;
export const SEMANTIC_WINDOW_MIN = 0.01;
/** Longue traîne textuelle : on écarte les résultats dont le score BM25 est très inférieur au meilleur. */
export const TEXT_RELATIVE_CUTOFF = 0.18;
/** Plancher absolu de similarité (E5 : des textes sans rapport restent autour de 0,72-0,76). */
export const SEMANTIC_FLOOR = 0.79;
export const SEMANTIC_MAX = 30;
const EVIDENCE_BONUS: Record<string, number> = { A: 0.0006, B: 0.0003, C: 0, D: 0 };
const POTENTIAL_ORDER: Record<string, number> = { high: 3, medium: 2, low: 1 };

export interface EngineState {
  docs: SearchDoc[];
  byId: Map<string, SearchDoc>;
  text: MiniSearch<SearchDoc>;
  vectors: Map<string, Float32Array>;
}

export function createEngine(docs: SearchDoc[]): EngineState {
  return { docs, byId: new Map(docs.map((d) => [d.id, d])), text: buildTextIndex(docs), vectors: new Map() };
}

function sortBrowse(docs: SearchDoc[], sort: SearchRequest["sort"]): SearchDoc[] {
  const byDate = (a: SearchDoc, b: SearchDoc) => (b.published_at ?? "").localeCompare(a.published_at ?? "");
  if (sort === "commercial") {
    return [...docs].sort(
      (a, b) =>
        (POTENTIAL_ORDER[b.commercial_potential ?? ""] ?? 0) - (POTENTIAL_ORDER[a.commercial_potential ?? ""] ?? 0) ||
        byDate(a, b),
    );
  }
  return [...docs].sort(byDate);
}

export function runSearch(
  state: EngineState,
  req: SearchRequest,
  queryVector: Float32Array | null,
  now: () => number = () => performance.now(),
): SearchResponse {
  const t0 = now();
  const filtered = state.docs.filter((d) => matchesFilters(d, req.filters));
  const allowed = new Set(filtered.map((d) => d.id));
  const q = req.query.trim();
  const limit = req.limit ?? 200;

  if (!q) {
    const docs = sortBrowse(filtered, req.sort).slice(0, limit);
    return {
      hits: docs.map((d) => ({ id: d.id, reasons: [], via: [] })),
      total: filtered.length,
      mode: "browse",
      tookMs: now() - t0,
    };
  }

  // 1. Texte
  const rawText = textSearch(state.text, q).filter((r) => allowed.has(r.id as string));
  const topText = rawText[0]?.score ?? 0;
  const textResults = rawText.filter((r) => r.score >= topText * TEXT_RELATIVE_CUTOFF);
  const textRank = new Map<string, number>();
  textResults.forEach((r, i) => textRank.set(r.id as string, i + 1));
  const textMatch = new Map(textResults.map((r) => [r.id as string, r.match]));

  // 2. Sémantique
  const semRank = new Map<string, number>();
  if (queryVector) {
    const sims: { id: string; s: number }[] = [];
    for (const d of filtered) {
      const v = state.vectors.get(d.id);
      if (v) sims.push({ id: d.id, s: dot(queryVector, v) });
    }
    sims.sort((a, b) => b.s - a.s);
    const top = sims[0]?.s ?? 0;
    const median = sims[Math.floor(sims.length / 2)]?.s ?? top;
    const window = Math.max(SEMANTIC_WINDOW_MIN, SEMANTIC_WINDOW_RATIO * (top - median));
    sims
      .filter((x) => x.s >= SEMANTIC_FLOOR && x.s >= top - window)
      .slice(0, SEMANTIC_MAX)
      .forEach((x, i) => semRank.set(x.id, i + 1));
  }

  // 3. Fusion RRF
  const ids = new Set([...textRank.keys(), ...semRank.keys()]);
  const scored: { id: string; score: number; via: SearchHit["via"] }[] = [];
  for (const id of ids) {
    const tr = textRank.get(id);
    const sr = semRank.get(id);
    let score = 0;
    const via: SearchHit["via"] = [];
    if (tr) {
      score += 1 / (RRF_K + tr);
      via.push("text");
    }
    if (sr) {
      score += 1 / (RRF_K + sr);
      via.push("semantic");
    }
    score += EVIDENCE_BONUS[state.byId.get(id)!.evidence_level] ?? 0;
    scored.push({ id, score, via });
  }
  scored.sort((a, b) => b.score - a.score);

  let ordered = scored;
  if (req.sort !== "relevance") {
    const pos = new Map(sortBrowse(scored.map((s) => state.byId.get(s.id)!), req.sort).map((d, i) => [d.id, i]));
    ordered = [...scored].sort((a, b) => pos.get(a.id)! - pos.get(b.id)!);
  }

  const hits: SearchHit[] = ordered.slice(0, limit).map(({ id, via }) => {
    const doc = state.byId.get(id)!;
    const reasons = via.includes("text") ? textReasons(textMatch.get(id)!, doc) : [];
    if (via.includes("semantic") && !via.includes("text")) {
      reasons.push("Proche par le sens de votre description, sans terme commun exact");
      const ctx = [doc.process_label, doc.function_label].filter(Boolean).join(" · ");
      if (ctx) reasons.push(`Contexte : ${ctx}`);
    } else if (via.length === 2) {
      reasons.push("Confirmé par la proximité de sens");
    }
    return { id, reasons, via };
  });

  return { hits, total: scored.length, mode: queryVector ? "hybrid" : "text", tookMs: now() - t0 };
}
