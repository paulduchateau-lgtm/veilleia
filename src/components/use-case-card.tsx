"use client";

import Link from "next/link";
import { clsx } from "clsx";
import type { CardDoc } from "@/lib/search/types";
import { EvidenceBadge, formatDate, KpiFigure, MaturityMeter, SyntheticBadge } from "./badges";
import { AddToCollection } from "./add-to-collection";

interface Props {
  doc: CardDoc;
  reasons?: string[];
  view?: "cards" | "list";
  selected?: boolean;
  onSelect?: (id: string, v: boolean) => void;
}

export function UseCaseCard({ doc, reasons = [], view = "cards", selected, onSelect }: Props) {
  const meta = [doc.industry_label, doc.function_label].filter(Boolean).join(" · ");
  const problem = doc.business_problem.length > 220 ? `${doc.business_problem.slice(0, 217).trimEnd()}…` : doc.business_problem;

  if (view === "list") {
    return (
      <article className="group grid grid-cols-[auto_1fr_auto] items-start gap-4 border-b border-line py-4 md:grid-cols-[auto_minmax(0,2.2fr)_minmax(0,1fr)_auto]">
        {onSelect && <SelectBox id={doc.id} checked={!!selected} onChange={onSelect} title={doc.title} />}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted">
            <span className="font-medium text-ink-2">{doc.company}</span>
            {meta && <span>· {meta}</span>}
            {doc.synthetic && <SyntheticBadge />}
          </div>
          <h3 className="mt-0.5 text-[15.5px] leading-snug font-medium tracking-tight">
            <Link href={`/use-cases/${doc.slug}`} className="hover:underline">
              {doc.title}
            </Link>
          </h3>
          <Reasons reasons={reasons} />
        </div>
        <div className="hidden md:block">
          <KpiFigure value={doc.primary_kpi_value} label={null} type={doc.primary_kpi_type} claim={doc.primary_kpi_claim} />
        </div>
        <div className="flex items-center gap-2">
          <EvidenceBadge level={doc.evidence_level} compact />
          <AddToCollection ids={[doc.id]} compact />
        </div>
      </article>
    );
  }

  return (
    <article
      className={clsx(
        "group relative flex flex-col rounded-[10px] border bg-surface p-5 transition-colors",
        selected ? "border-olive" : "border-line hover:border-line-strong",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-[12px] leading-snug text-muted">
          <div className="truncate font-medium text-ink-2">{doc.company}</div>
          {meta && <div className="truncate">{meta}</div>}
        </div>
        <div className="relative z-10 flex shrink-0 items-center gap-1">
          {onSelect && <SelectBox id={doc.id} checked={!!selected} onChange={onSelect} title={doc.title} />}
          <AddToCollection ids={[doc.id]} compact />
        </div>
      </div>
      <h3 className="mt-3 text-[16.5px] leading-snug font-medium tracking-tight text-balance">
        <Link href={`/use-cases/${doc.slug}`} className="after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
          {doc.title}
        </Link>
      </h3>
      <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">{problem}</p>
      <Reasons reasons={reasons} />
      <div className="mt-auto pt-5">
        <div className="border-t border-line pt-4">
          <KpiFigure value={doc.primary_kpi_value} label={doc.primary_kpi_label} type={doc.primary_kpi_type} claim={doc.primary_kpi_claim} />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <MaturityMeter maturity={doc.maturity} />
          <div className="flex items-center gap-2">
            {doc.synthetic && <SyntheticBadge />}
            <EvidenceBadge level={doc.evidence_level} compact />
          </div>
        </div>
        <div className="mt-2 font-mono text-[10.5px] text-faint">Publiée le {formatDate(doc.published_at)}</div>
      </div>
    </article>
  );
}

function Reasons({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return null;
  return (
    <ul className="mt-2.5 space-y-0.5" aria-label="Pourquoi ce résultat">
      {reasons.slice(0, 3).map((r) => (
        <li key={r} className="flex gap-1.5 text-[12px] leading-snug text-olive">
          <span aria-hidden className="mt-[5px] h-1 w-1 shrink-0 bg-olive" />
          {r}
        </li>
      ))}
    </ul>
  );
}

function SelectBox({ id, checked, onChange, title }: { id: string; checked: boolean; onChange: (id: string, v: boolean) => void; title: string }) {
  return (
    <label className="relative z-10 grid h-8 w-8 cursor-pointer place-items-center rounded-md hover:bg-paper-2">
      <input
        type="checkbox"
        className="h-4 w-4 accent-[var(--color-olive)]"
        checked={checked}
        onChange={(e) => onChange(id, e.target.checked)}
      />
      <span className="sr-only">Sélectionner « {title} »</span>
    </label>
  );
}
