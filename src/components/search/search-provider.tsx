"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { WorkerIn, WorkerOut } from "@/workers/search.worker";
import type { SearchRequest, SearchResponse, SemanticState } from "@/lib/search/types";

/**
 * Fournit la recherche locale à toute l'application. Le worker est créé à la première utilisation
 * et conservé pendant la navigation. La requête en cours vit uniquement en mémoire (jamais dans
 * l'URL, le stockage local ou un journal).
 */
interface SearchCtx {
  ready: boolean;
  count: number;
  semantic: SemanticState;
  error: string | null;
  ensureStarted: () => void;
  search: (req: SearchRequest) => Promise<SearchResponse>;
  semanticEnabled: boolean;
  setSemanticEnabled: (v: boolean) => void;
}

const Ctx = createContext<SearchCtx | null>(null);

/** Requête transmise d'une page à l'autre, en mémoire uniquement (jamais URL ni stockage). */
let pendingQuery = "";
export function setPendingQuery(q: string) {
  pendingQuery = q;
}
export function takePendingQuery(): string {
  const q = pendingQuery;
  pendingQuery = "";
  return q;
}
const PREF_KEY = "aucl:semantic"; // préférence d'affichage, pas une donnée de recherche

export function SearchProvider({ children }: { children: React.ReactNode }) {
  const workerRef = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, (r: SearchResponse) => void>());
  const seq = useRef(0);
  const [ready, setReady] = useState(false);
  const [count, setCount] = useState(0);
  const [semantic, setSemantic] = useState<SemanticState>({ status: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [semanticEnabled, setSemanticEnabledState] = useState(true);
  const readyWaiters = useRef<(() => void)[]>([]);

  useEffect(() => {
    // Préférence locale lue après hydratation (pas de rendu serveur divergent).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(PREF_KEY) === "off") setSemanticEnabledState(false);
  }, []);

  const start = useCallback(
    (withSemantic: boolean) => {
      if (workerRef.current) return;
      const w = new Worker(new URL("../../workers/search.worker.ts", import.meta.url), { type: "module" });
      workerRef.current = w;
      w.onmessage = (ev: MessageEvent<WorkerOut>) => {
        const m = ev.data;
        if (m.type === "ready") {
          setReady(true);
          setCount(m.count);
          readyWaiters.current.splice(0).forEach((f) => f());
        } else if (m.type === "semantic") setSemantic(m.state);
        else if (m.type === "result") {
          pending.current.get(m.reqId)?.(m.response);
          pending.current.delete(m.reqId);
        } else if (m.type === "error") setError(m.message);
      };
      w.onerror = () => setError("Le moteur de recherche local n'a pas pu démarrer.");
      const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      const msg: WorkerIn = {
        type: "init",
        indexUrl: "/api/search-index",
        semantic: withSemantic && !saveData,
        modelHost: process.env.NEXT_PUBLIC_MODEL_HOST || null,
        wasmPath: "/ort/",
      };
      w.postMessage(msg);
    },
    [],
  );

  const ensureStarted = useCallback(() => {
    start(localStorage.getItem(PREF_KEY) !== "off");
  }, [start]);

  const setSemanticEnabled = useCallback((v: boolean) => {
    localStorage.setItem(PREF_KEY, v ? "on" : "off");
    setSemanticEnabledState(v);
    // Redémarrage du worker pour appliquer le choix.
    workerRef.current?.terminate();
    workerRef.current = null;
    setReady(false);
    setSemantic({ status: "idle" });
    start(v);
  }, [start]);

  const search = useCallback(
    (req: SearchRequest) =>
      new Promise<SearchResponse>((resolve) => {
        const send = () => {
          const reqId = ++seq.current;
          pending.current.set(reqId, resolve);
          workerRef.current!.postMessage({ type: "search", reqId, request: req } satisfies WorkerIn);
        };
        if (ready && workerRef.current) send();
        else readyWaiters.current.push(send);
      }),
    [ready],
  );

  useEffect(() => () => workerRef.current?.terminate(), []);

  const value = useMemo(
    () => ({ ready, count, semantic, error, ensureStarted, search, semanticEnabled, setSemanticEnabled }),
    [ready, count, semantic, error, ensureStarted, search, semanticEnabled, setSemanticEnabled],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSearch() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSearch hors SearchProvider");
  return c;
}
