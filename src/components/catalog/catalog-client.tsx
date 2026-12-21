"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Download, LayoutGrid, List, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { clsx } from "clsx";
import type { CardDoc, SearchFilters, SearchHit, SortKey } from "@/lib/search/types";
import { filtersFromParams, filtersToParams, matchesFilters } from "@/lib/search/filters";
import type { FacetGroup } from "@/lib/data/facets";
import { SearchBox, SearchStatus } from "@/components/search/search-box";
import { takePendingQuery, useSearch } from "@/components/search/search-provider";
import { UseCaseCard } from "@/components/use-case-card";
import { AddToCollection } from "@/components/add-to-collection";

const PAGE = 24;
const SORTS: { value: SortKey; label: string }[] = [
  { value: "relevance", label: "Pertinence" },
  { value: "date", label: "Date de publication" },
  { value: "commercial", label: "Potentiel commercial" },
];

export function CatalogClient({ cards, facets, suggestions }: { cards: CardDoc[]; facets: FacetGroup[]; suggestions: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { search, semantic, ensureStarted, error: engineError } = useSearch();

  // Filtres : état local immédiat, reflété dans l'URL (partageable) ; l'URL fait foi au chargement.
  const urlFilters = useMemo(() => filtersFromParams(new URLSearchParams(params.toString())), [params]);
  const [filters, setFiltersState] = useState<SearchFilters>(urlFilters);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFiltersState(urlFilters);
  }, [urlFilters]);
  const sort = (params.get("sort") as SortKey) || "relevance";
  const view = params.get("view") === "list" ? "list" : "cards";

  // La requête n'est jamais lue depuis l'URL : elle arrive en mémoire depuis l'accueil.
  const [query, setQuery] = useState(takePendingQuery);
  const [submitted, setSubmitted] = useState(query);
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [mode, setMode] = useState<"hybrid" | "text" | "browse">("browse");
  const [loading, setLoading] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showFilters, setShowFilters] = useState(false);
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const reqRef = useRef(0);

  const setParams = useCallback(
    (mut: (p: URLSearchParams) => URLSearchParams) => {
      const p = mut(new URLSearchParams(params.toString()));
      p.delete("q");
      const s = p.toString();
      router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const setFilters = (f: SearchFilters) => {
    setFiltersState(f);
    setParams((p) => filtersToParams(f, p));
  };

  // Debounce de la saisie.
  useEffect(() => {
    const t = setTimeout(() => setSubmitted(query), 280);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (submitted.trim()) ensureStarted();
  }, [submitted, ensureStarted]);

  // Exécution : sans requête → tri/filtre local ; avec requête → worker (hybride ou texte).
  const semanticReady = semantic.status === "ready";
  useEffect(() => {
    const id = ++reqRef.current;
    const q = submitted.trim();
    if (!q) {
      // Navigation sans requête : filtrage et tri effectués localement, sans worker.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHits(null);
      setMode("browse");
      return;
    }
    if (engineError) {
      const needle = q.toLowerCase();
      setHits(
        cards
          .filter((c) => matchesFilters(c, filters))
          .filter((c) => `${c.title} ${c.company} ${c.business_problem} ${c.tags.join(" ")}`.toLowerCase().includes(needle))
          .map((c) => ({ id: c.id, reasons: ["Correspondance exacte (mode dégradé)"], via: ["text"] })),
      );
      setMode("text");
      return;
    }
    setLoading(true);
    search({ query: q, filters, sort, limit: 500 }).then((r) => {
      if (id !== reqRef.current) return;
      setHits(r.hits);
      setMode(r.mode);
      setLoading(false);
      setLimit(PAGE);
    });
  }, [submitted, filters, sort, search, semanticReady, engineError, cards]);

  const results: { doc: CardDoc; reasons: string[] }[] = useMemo(() => {
    if (hits) return hits.map((h) => ({ doc: byId.get(h.id)!, reasons: h.reasons })).filter((r) => r.doc);
    const filtered = cards.filter((c) => matchesFilters(c, filters));
    const byDate = (a: CardDoc, b: CardDoc) => (b.published_at ?? "").localeCompare(a.published_at ?? "");
    const pot = { high: 3, medium: 2, low: 1 } as Record<string, number>;
    filtered.sort(sort === "commercial" ? (a, b) => (pot[b.commercial_potential ?? ""] ?? 0) - (pot[a.commercial_potential ?? ""] ?? 0) || byDate(a, b) : byDate);
    return filtered.map((doc) => ({ doc, reasons: [] }));
  }, [hits, cards, filters, sort, byId]);

  const activeCount = Object.values(filters).reduce((n, v) => n + (v?.length ?? 0), 0);
  const toggleSel = (id: string, v: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });

  return (
    <div className="mx-auto max-w-[1240px] px-5 pt-8 md:px-8">
      <div className="max-w-3xl">
        <p className="eyebrow">Catalogue</p>
        <h1 className="mt-2 text-[30px] leading-tight font-semibold tracking-tight">Références documentées</h1>
      </div>

      <div className="mt-6 max-w-3xl">
        <SearchBox value={query} onChange={setQuery} onSubmit={(v) => setSubmitted(v)} />
        <div className="mt-2.5">
          <SearchStatus />
        </div>
        {!query && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {suggestions.slice(0, 4).map((s) => (
              <button key={s} type="button" className="chip h-auto py-1 text-left leading-snug hover:border-ink-2" onClick={() => setQuery(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[250px_minmax(0,1fr)]">
        <aside className={clsx("lg:block", showFilters ? "block" : "hidden")} aria-label="Filtres">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Filtres</p>
            {activeCount > 0 && (
              <button type="button" onClick={() => setFilters({})} className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink">
                <RotateCcw size={12} /> Réinitialiser
              </button>
            )}
          </div>
          <div className="mt-3 divide-y divide-line border-y border-line">
            {facets.map((g) => (
              <FacetBlock key={g.key} group={g} selected={filters[g.key] ?? []} onChange={(v) => setFilters({ ...filters, [g.key]: v })} />
            ))}
          </div>
        </aside>

        <section aria-label="Résultats" className="min-w-0">
          <div className="flex flex-wrap items-center gap-3 border-b border-line pb-3">
            <button type="button" className="btn lg:hidden" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
              <SlidersHorizontal size={15} /> Filtres {activeCount > 0 && `(${activeCount})`}
            </button>
            <p className="text-[13.5px] text-ink-2" aria-live="polite">
              <span className="font-semibold text-ink tabular-nums">{results.length}</span>{" "}
              {results.length > 1 ? "références" : "référence"}
              {mode !== "browse" && (
                <span className="text-muted"> · {mode === "hybrid" ? "recherche hybride (sens + mots)" : "recherche textuelle"}</span>
              )}
              {loading && <span className="text-muted"> · recherche…</span>}
            </p>
            <div className="ml-auto flex items-center gap-2">
              <label className="sr-only" htmlFor="sort">Trier par</label>
              <select
                id="sort"
                value={sort}
                onChange={(e) => setParams((p) => (e.target.value === "relevance" ? (p.delete("sort"), p) : (p.set("sort", e.target.value), p)))}
                className="h-9 rounded-md border border-line-strong bg-surface px-2 text-[13px]"
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    Tri : {s.label}
                  </option>
                ))}
              </select>
              <div className="flex rounded-md border border-line-strong bg-surface p-0.5" role="group" aria-label="Affichage">
                {(["cards", "list"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setParams((p) => (v === "cards" ? (p.delete("view"), p) : (p.set("view", v), p)))}
                    className={clsx("grid h-7 w-8 place-items-center rounded-[4px]", view === v ? "bg-ink text-paper" : "text-muted hover:text-ink")}
                    title={v === "cards" ? "Vue cartes" : "Vue liste"}
                  >
                    {v === "cards" ? <LayoutGrid size={14} /> : <List size={14} />}
                    <span className="sr-only">{v === "cards" ? "Vue cartes" : "Vue liste"}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <ActiveFilters facets={facets} filters={filters} onChange={setFilters} />

          {selected.size > 0 && (
            <div className="sticky top-16 z-20 mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-olive/40 bg-olive-soft px-3 py-2 text-[13px]">
              <span className="font-medium text-olive">{selected.size} sélectionnée(s)</span>
              <AddToCollection ids={[...selected]} label="Ajouter à une sélection" onDone={() => setSelected(new Set())} />
              <a className="btn" href={`/api/export?format=csv&ids=${[...selected].join(",")}`}>
                <Download size={14} /> CSV
              </a>
              <a className="btn" href={`/api/export?format=json&ids=${[...selected].join(",")}`}>
                <Download size={14} /> JSON
              </a>
              <button type="button" className="btn btn-ghost ml-auto" onClick={() => setSelected(new Set())}>
                <X size={14} /> Vider
              </button>
            </div>
          )}

          {results.length === 0 ? (
            <EmptyState hasQuery={!!submitted.trim()} hasFilters={activeCount > 0} onReset={() => setFilters({})} />
          ) : (
            <>
              <div className={clsx("mt-5", view === "cards" ? "grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-3" : "border-t border-line")}>
                {results.slice(0, limit).map(({ doc, reasons }) => (
                  <UseCaseCard key={doc.id} doc={doc} reasons={reasons} view={view} selected={selected.has(doc.id)} onSelect={toggleSel} />
                ))}
              </div>
              {results.length > limit && (
                <div className="mt-8 flex justify-center">
                  <button type="button" className="btn" onClick={() => setLimit((l) => l + PAGE)}>
                    Afficher {Math.min(PAGE, results.length - limit)} références de plus
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function FacetBlock({ group, selected, onChange }: { group: FacetGroup; selected: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(selected.length > 0 || ["business_function", "industry"].includes(group.key));
  const [all, setAll] = useState(false);
  const opts = all ? group.options : group.options.slice(0, 7);
  return (
    <div className="py-2.5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between py-1 text-left text-[13px] font-medium">
        {group.label}
        <span className="flex items-center gap-1.5 text-muted">
          {selected.length > 0 && <span className="rounded-full bg-olive px-1.5 font-mono text-[10.5px] text-paper">{selected.length}</span>}
          <ChevronDown size={14} className={clsx("transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {open && (
        <fieldset className="mt-1.5 space-y-0.5">
          <legend className="sr-only">{group.label}</legend>
          {opts.map((o) => {
            const checked = selected.includes(o.value);
            return (
              <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-[13px] hover:bg-paper-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onChange(checked ? selected.filter((v) => v !== o.value) : [...selected, o.value])}
                  className="h-3.5 w-3.5 accent-[var(--color-olive)]"
                />
                <span className="flex-1 leading-tight text-ink-2">{o.label}</span>
                <span className="font-mono text-[11px] text-faint tabular-nums">{o.count}</span>
              </label>
            );
          })}
          {group.options.length > 7 && (
            <button type="button" className="px-1 pt-1 text-[12px] text-muted underline decoration-line-strong" onClick={() => setAll((a) => !a)}>
              {all ? "Moins" : `Voir les ${group.options.length} valeurs`}
            </button>
          )}
        </fieldset>
      )}
    </div>
  );
}

function ActiveFilters({ facets, filters, onChange }: { facets: FacetGroup[]; filters: SearchFilters; onChange: (f: SearchFilters) => void }) {
  const chips = facets.flatMap((g) =>
    (filters[g.key] ?? []).map((v) => ({ key: g.key, value: v, label: g.options.find((o) => o.value === v)?.label ?? v })),
  );
  if (!chips.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {chips.map((c) => (
        <button
          key={`${c.key}:${c.value}`}
          type="button"
          className="chip border-olive/30 bg-olive-soft text-olive hover:border-olive"
          onClick={() => onChange({ ...filters, [c.key]: (filters[c.key] ?? []).filter((v) => v !== c.value) })}
          aria-label={`Retirer le filtre ${c.label}`}
        >
          {c.label} <X size={12} />
        </button>
      ))}
    </div>
  );
}

function EmptyState({ hasQuery, hasFilters, onReset }: { hasQuery: boolean; hasFilters: boolean; onReset: () => void }) {
  return (
    <div className="mt-10 rounded-[10px] border border-dashed border-line-strong px-6 py-12 text-center">
      <p className="text-[15px] font-medium">Aucune référence ne correspond.</p>
      <p className="mx-auto mt-2 max-w-md text-[13.5px] text-muted">
        {hasQuery
          ? "Reformulez la problématique avec les mots du client (processus, irritant, volume), ou élargissez les filtres."
          : "Aucune fiche publiée ne combine ces critères."}
      </p>
      {hasFilters && (
        <button type="button" className="btn mt-5" onClick={onReset}>
          <RotateCcw size={14} /> Réinitialiser les filtres
        </button>
      )}
    </div>
  );
}
