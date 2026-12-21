import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getPublicCatalog } from "@/lib/data/catalog";
import { formatDate } from "@/components/badges";

export const metadata: Metadata = { title: "Veille hebdomadaire" };
export const revalidate = 300;

export default async function EditionsPage() {
  const c = await getPublicCatalog();
  return (
    <div className="mx-auto max-w-[960px] px-5 pt-8 md:px-8">
      <p className="eyebrow">Veille hebdomadaire</p>
      <h1 className="mt-2 text-[30px] font-semibold tracking-tight">Éditions</h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-2">
        Chaque lundi, une veille identifie de nouveaux cas documentés. Après vérification éditoriale, les références rejoignent le catalogue avec une fiche permanente.
      </p>
      <ol className="mt-10 divide-y divide-line border-y border-line">
        {c.editions.length === 0 && <li className="py-10 text-center text-muted">Aucune édition publiée.</li>}
        {c.editions.map((e) => (
          <li key={e.id}>
            <Link href={`/editions/${e.id}`} className="group grid gap-2 py-6 md:grid-cols-[140px_minmax(0,1fr)_auto] md:gap-8">
              <span className="font-mono text-[12px] text-muted">{formatDate(e.edition_date)}</span>
              <span>
                <span className="block text-[18px] font-semibold tracking-tight group-hover:underline">{e.title}</span>
                {e.executive_summary && <span className="mt-1.5 line-clamp-2 block text-[14px] leading-relaxed text-ink-2">{e.executive_summary}</span>}
              </span>
              <span className="flex items-start gap-1.5 font-mono text-[12px] text-faint">
                {e.use_case_ids.length} réf. <ArrowUpRight size={14} className="text-muted group-hover:text-ink" />
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
