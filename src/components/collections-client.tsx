"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Check, ClipboardCopy, Download, Pencil, Printer, Trash2, X } from "lucide-react";
import { clsx } from "clsx";
import { useCollections } from "@/lib/collections";
import type { CardDoc } from "@/lib/search/types";
import { EvidenceBadge, KpiFigure, SyntheticBadge } from "./badges";

export function CollectionsClient({ cards, summaries }: { cards: CardDoc[]; summaries: Record<string, string> }) {
  const { collections, create, rename, remove, toggle, move } = useCollections();
  const byId = new Map(cards.map((c) => [c.id, c]));
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = collections.find((c) => c.id === activeId) ?? collections[0] ?? null;
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);

  const items = active ? active.items.map((id) => byId.get(id)).filter((d): d is CardDoc => !!d) : [];
  const missing = active ? active.items.filter((id) => !byId.has(id)) : [];

  const copyAll = async () => {
    if (!active) return;
    const text = [
      `Sélection : ${active.name} (${items.length} références)`,
      "",
      ...items.map((d, i) => `${i + 1}. ${summaries[d.id] ?? d.title}`).join("\n\n----------\n\n").split("\n"),
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="mx-auto max-w-[1240px] px-5 pt-8 md:px-8">
      <p className="eyebrow no-print">Mes sélections</p>
      <h1 className="no-print mt-2 text-[30px] font-semibold tracking-tight">Préparer un rendez-vous</h1>
      <p className="no-print mt-3 max-w-2xl text-[14px] leading-relaxed text-muted">
        Les sélections sont enregistrées dans ce navigateur uniquement. Elles ne sont pas synchronisées entre appareils et disparaissent si vous effacez les données du site.
        N&apos;y associez pas de nom de client ni d&apos;information confidentielle.
      </p>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="no-print">
          <ul className="space-y-1">
            {collections.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  aria-current={active?.id === c.id}
                  className={clsx(
                    "flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-[14px]",
                    active?.id === c.id ? "bg-ink text-paper" : "hover:bg-paper-2",
                  )}
                >
                  <span className="truncate">{c.name}</span>
                  <span className="font-mono text-[11px] opacity-60">{c.items.length}</span>
                </button>
              </li>
            ))}
          </ul>
          <form
            className="mt-3 flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              setActiveId(create(name).id);
              setName("");
            }}
          >
            <label htmlFor="col-name" className="sr-only">Nom de la nouvelle sélection</label>
            <input
              id="col-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="Nouvelle sélection"
              className="h-9 min-w-0 flex-1 rounded-md border border-line-strong bg-surface px-2.5 text-[13.5px]"
            />
            <button className="btn" type="submit">Créer</button>
          </form>
        </aside>

        <section className="min-w-0">
          {!active ? (
            <div className="rounded-[10px] border border-dashed border-line-strong px-6 py-14 text-center">
              <p className="text-[15px] font-medium">Aucune sélection.</p>
              <p className="mt-2 text-[13.5px] text-muted">
                Créez-en une ici, ou utilisez « Ajouter à une sélection » depuis le <Link href="/use-cases" className="underline">catalogue</Link>.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3 border-b border-line pb-4">
                {editing ? (
                  <form
                    className="flex gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const v = new FormData(e.currentTarget).get("n");
                      rename(active.id, String(v ?? ""));
                      setEditing(false);
                    }}
                  >
                    <input name="n" defaultValue={active.name} maxLength={80} autoFocus aria-label="Nom" className="h-9 rounded-md border border-line-strong bg-surface px-2.5 text-[15px]" />
                    <button className="btn" type="submit"><Check size={14} /></button>
                    <button className="btn btn-ghost" type="button" onClick={() => setEditing(false)}><X size={14} /></button>
                  </form>
                ) : (
                  <h2 className="text-[22px] font-semibold tracking-tight">{active.name}</h2>
                )}
                <div className="no-print ml-auto flex flex-wrap gap-2">
                  <button className="btn btn-ghost" type="button" onClick={() => setEditing(true)} title="Renommer"><Pencil size={14} /></button>
                  <button className="btn" type="button" onClick={copyAll} disabled={!items.length}>
                    {copied ? <Check size={14} /> : <ClipboardCopy size={14} />} {copied ? "Synthèse copiée" : "Copier la synthèse"}
                  </button>
                  <button className="btn" type="button" onClick={() => window.print()} disabled={!items.length}>
                    <Printer size={14} /> Imprimer
                  </button>
                  {items.length > 0 && (
                    <a className="btn" href={`/api/export?format=csv&ids=${items.map((d) => d.id).join(",")}`}>
                      <Download size={14} /> CSV
                    </a>
                  )}
                  <button
                    className="btn btn-ghost text-danger"
                    type="button"
                    onClick={() => confirm(`Supprimer la sélection « ${active.name} » ?`) && remove(active.id)}
                    title="Supprimer la sélection"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              {missing.length > 0 && (
                <p className="mt-3 text-[12.5px] text-warn">
                  {missing.length} fiche(s) de cette sélection ne sont plus publiées et ne sont pas affichées.
                </p>
              )}
              {items.length === 0 ? (
                <p className="mt-8 text-[14px] text-muted">Sélection vide. Ajoutez des références depuis le catalogue ou une fiche.</p>
              ) : (
                <ol className="mt-2">
                  {items.map((d, i) => (
                    <li key={d.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-4 border-b border-line py-5">
                      <span className="pt-0.5 font-mono text-[12px] text-faint tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                          {d.company} · {[d.industry_label, d.function_label].filter(Boolean).join(" · ")}
                          {d.synthetic && <SyntheticBadge />}
                        </p>
                        <Link href={`/use-cases/${d.slug}`} className="mt-0.5 block text-[16px] font-medium tracking-tight hover:underline">
                          {d.title}
                        </Link>
                        <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-2">{d.business_problem}</p>
                        <div className="mt-3 flex flex-wrap items-end gap-6">
                          <KpiFigure value={d.primary_kpi_value} label={d.primary_kpi_label} type={d.primary_kpi_type} claim={d.primary_kpi_claim} />
                          <EvidenceBadge level={d.evidence_level} />
                        </div>
                      </div>
                      <div className="no-print flex flex-col gap-1">
                        <button className="btn btn-ghost h-8 px-2" type="button" onClick={() => move(active.id, d.id, -1)} disabled={i === 0} aria-label="Monter">
                          <ArrowUp size={14} />
                        </button>
                        <button className="btn btn-ghost h-8 px-2" type="button" onClick={() => move(active.id, d.id, 1)} disabled={i === items.length - 1} aria-label="Descendre">
                          <ArrowDown size={14} />
                        </button>
                        <button className="btn btn-ghost h-8 px-2" type="button" onClick={() => toggle(active.id, d.id)} aria-label="Retirer de la sélection">
                          <X size={14} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
