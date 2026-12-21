"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { SearchBox, SearchStatus } from "./search/search-box";
import { setPendingQuery, useSearch } from "./search/search-provider";

/** Recherche d'accueil : la requête est transmise au catalogue en mémoire, jamais dans l'URL. */
export function HomeSearch({ suggestions }: { suggestions: string[] }) {
  const [q, setQ] = useState("");
  const router = useRouter();
  const { ensureStarted } = useSearch();
  const go = (v: string) => {
    if (!v.trim()) return;
    setPendingQuery(v);
    ensureStarted();
    router.push("/use-cases");
  };
  return (
    <div>
      <SearchBox value={q} onChange={setQ} onSubmit={go} size="lg" />
      <div className="mt-3 flex justify-center">
        <SearchStatus />
      </div>
      <div className="mt-6">
        <p className="eyebrow text-center">Exemples de problématiques</p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => go(s)} className="chip h-auto py-1.5 text-left text-[12.5px] leading-snug hover:border-ink-2 hover:text-ink">
              {s}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-6 text-center text-[12px] text-muted">
        N&apos;indiquez ni nom de client ni information confidentielle : décrivez la situation de façon générique.
      </p>
    </div>
  );
}
