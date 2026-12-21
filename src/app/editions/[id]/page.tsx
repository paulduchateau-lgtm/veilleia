import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Mail } from "lucide-react";
import { getPublicCatalog } from "@/lib/data/catalog";
import { toCardDocs } from "@/lib/data/search-docs";
import { formatDate } from "@/components/badges";
import { UseCaseCard } from "@/components/use-case-card";

export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/editions/[id]">): Promise<Metadata> {
  const { id } = await params;
  const c = await getPublicCatalog();
  const e = c.editions.find((x) => x.id === id);
  return { title: e?.title ?? "Édition" };
}

export default async function EditionPage({ params }: PageProps<"/editions/[id]">) {
  const { id } = await params;
  const c = await getPublicCatalog();
  const e = c.editions.find((x) => x.id === id);
  if (!e) notFound();
  const cards = toCardDocs(c);
  const refs = e.use_case_ids.map((i) => cards.find((d) => d.id === i)).filter((d) => d !== undefined);
  const demoTitles = c.demos.filter((d) => e.use_case_ids.includes(d.use_case_id));

  return (
    <article className="mx-auto max-w-[1240px] px-5 pt-6 md:px-8">
      <Link href="/editions" className="no-print inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft size={14} /> Toutes les éditions
      </Link>
      <header className="mt-6 max-w-3xl">
        <p className="eyebrow">
          {formatDate(e.edition_date, "long")}
          {e.research_period_start && ` · période couverte du ${formatDate(e.research_period_start)} au ${formatDate(e.research_period_end)}`}
        </p>
        <h1 className="mt-2 text-[34px] leading-tight font-semibold tracking-tight">{e.title}</h1>
        {e.executive_summary && <p className="mt-4 text-[16.5px] leading-relaxed text-ink-2">{e.executive_summary}</p>}
        <a href={`/api/newsletter/${e.id}`} className="btn no-print mt-5" download={`newsletter-${e.id}.html`}>
          <Mail size={15} /> Télécharger le HTML newsletter
        </a>
      </header>

      <section className="mt-12" aria-labelledby="refs">
        <h2 id="refs" className="border-b border-line pb-3 text-[19px] font-semibold tracking-tight">
          Nouvelles références <span className="font-mono text-[13px] font-normal text-faint">{refs.length}</span>
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {refs.map((d) => (
            <UseCaseCard key={d.id} doc={d} />
          ))}
        </div>
      </section>

      <div className="mt-14 grid gap-10 md:grid-cols-2">
        <Block title="Signaux marché" items={e.market_signals} />
        <Block title="Opportunités commerciales" items={e.commercial_recommendations} />
        <Block title="Démonstrateurs prioritaires" items={e.demo_priorities.length ? e.demo_priorities : demoTitles.map((d) => d.title)} />
        <div>
          <h2 className="border-b border-line pb-3 text-[17px] font-semibold tracking-tight">Limites méthodologiques</h2>
          <p className="mt-4 text-[14.5px] leading-relaxed text-muted">{e.limitations ?? "Non précisées."}</p>
        </div>
      </div>
    </article>
  );
}

function Block({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h2 className="border-b border-line pb-3 text-[17px] font-semibold tracking-tight">{title}</h2>
      {items.length ? (
        <ul className="mt-4 space-y-2.5">
          {items.map((s) => (
            <li key={s} className="flex gap-2.5 text-[14.5px] leading-relaxed text-ink-2">
              <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 bg-olive" />
              {s}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-[14px] text-faint">Rien à signaler.</p>
      )}
    </section>
  );
}
