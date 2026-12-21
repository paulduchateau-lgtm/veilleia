import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getPublicCatalog } from "@/lib/data/catalog";
import { toCardDocs } from "@/lib/data/search-docs";
import { SEARCH_SUGGESTIONS } from "@/lib/data/facets";
import { activeOptions, labelOf } from "@/lib/taxonomy";
import { DEMO_STATUS_LABELS } from "@/lib/schema";
import { HomeSearch } from "@/components/home-search";
import { UseCaseCard } from "@/components/use-case-card";
import { formatDate } from "@/components/badges";

export const revalidate = 300;

export default async function Home() {
  const c = await getPublicCatalog();
  const cards = toCardDocs(c);
  const count = (key: "business_function" | "industry", v: string) => c.useCases.filter((u) => u[key] === v).length;
  const functions = activeOptions(c.taxonomy, "business_function").map((o) => ({ ...o, n: count("business_function", o.value) })).filter((o) => o.n);
  const industries = activeOptions(c.taxonomy, "industry").map((o) => ({ ...o, n: count("industry", o.value) })).filter((o) => o.n);
  const edition = c.editions[0];
  const demos = c.demos
    .filter((d) => ["available", "in_development", "to_develop"].includes(d.status))
    .sort((a, b) => ["available", "in_development", "to_develop"].indexOf(a.status) - ["available", "in_development", "to_develop"].indexOf(b.status))
    .slice(0, 3);
  const evidenceAB = c.useCases.filter((u) => u.evidence_level === "A" || u.evidence_level === "B").length;
  const synthetic = c.useCases.some((u) => u.reference_type === "synthetic");

  const stats = [
    { value: c.useCases.length, label: "références publiées" },
    { value: evidenceAB, label: "avec preuve A ou B" },
    { value: new Set(c.useCases.map((u) => u.industry).filter(Boolean)).size, label: "secteurs couverts" },
    { value: c.demos.length, label: "démonstrateurs identifiés" },
  ];

  return (
    <div>
      <section className="border-b border-line">
        <div className="mx-auto max-w-[1240px] px-5 pt-16 pb-14 md:px-8 md:pt-24">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-[40px] leading-[1.05] font-semibold tracking-[-0.025em] text-balance md:text-[56px]">
              Trouvez le bon cas d&apos;usage IA.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-[17px] leading-relaxed text-ink-2 text-balance">
              Des retours d&apos;expérience documentés pour identifier, qualifier et concrétiser les opportunités IA de vos clients.
            </p>
          </div>
          <div className="mx-auto mt-10 max-w-3xl">
            <HomeSearch suggestions={SEARCH_SUGGESTIONS} />
          </div>
          <dl className="mx-auto mt-14 grid max-w-3xl grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="bg-paper px-4 py-4">
                <dt className="sr-only">{s.label}</dt>
                <dd className="text-[26px] font-semibold tracking-tight tabular-nums">{s.value}</dd>
                <dd className="text-[12.5px] text-muted">{s.label}</dd>
              </div>
            ))}
          </dl>
          {synthetic && (
            <p className="mx-auto mt-3 max-w-3xl text-center text-[12px] text-muted">
              Le catalogue contient des fiches synthétiques de démonstration, signalées comme telles. Elles ne sont pas des références citables.
            </p>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-[1240px] px-5 md:px-8">
        <section className="py-14" aria-labelledby="latest">
          <SectionHead id="latest" eyebrow="Nouveautés" title="Dernières références publiées" href="/use-cases?sort=date" cta="Tout le catalogue" />
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.slice(0, 6).map((d) => (
              <UseCaseCard key={d.id} doc={d} />
            ))}
          </div>
        </section>

        <section className="grid gap-12 border-t border-line py-14 md:grid-cols-2" aria-label="Accès par fonction et par secteur">
          <div>
            <p className="eyebrow">Par fonction métier</p>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {functions.map((f) => (
                <li key={f.value}>
                  <Link href={`/use-cases?business_function=${f.value}`} className="flex items-center justify-between py-2.5 text-[14.5px] hover:text-olive">
                    {f.label}
                    <span className="font-mono text-[12px] text-faint tabular-nums">{f.n}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="eyebrow">Par secteur</p>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {industries.map((f) => (
                <li key={f.value}>
                  <Link href={`/use-cases?industry=${f.value}`} className="flex items-center justify-between py-2.5 text-[14.5px] hover:text-olive">
                    {f.label}
                    <span className="font-mono text-[12px] text-faint tabular-nums">{f.n}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="grid gap-12 border-t border-line py-14 lg:grid-cols-[1.3fr_1fr]">
          {edition && (
            <div aria-labelledby="edition">
              <p className="eyebrow">Veille hebdomadaire · {formatDate(edition.edition_date, "long")}</p>
              <h2 id="edition" className="mt-2 text-[24px] font-semibold tracking-tight">
                {edition.title}
              </h2>
              {edition.executive_summary && <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-2">{edition.executive_summary}</p>}
              <ul className="mt-5 space-y-2">
                {edition.use_case_ids.slice(0, 4).map((id) => {
                  const uc = c.useCases.find((u) => u.id === id);
                  return uc ? (
                    <li key={id}>
                      <Link href={`/use-cases/${uc.slug}`} className="group flex items-baseline gap-2 text-[14.5px]">
                        <span className="h-1.5 w-1.5 shrink-0 translate-y-[-2px] bg-olive" aria-hidden />
                        <span className="group-hover:underline">{uc.title}</span>
                        <span className="text-[12.5px] text-muted">— {uc.company}</span>
                      </Link>
                    </li>
                  ) : null;
                })}
              </ul>
              <Link href={`/editions/${edition.id}`} className="btn mt-6">
                Lire l&apos;édition <ArrowUpRight size={14} />
              </Link>
            </div>
          )}
          <div aria-labelledby="demos">
            <p className="eyebrow">Démonstrateurs prioritaires</p>
            <h2 id="demos" className="sr-only">Démonstrateurs prioritaires</h2>
            <ul className="mt-4 space-y-3">
              {demos.map((d) => {
                const uc = c.useCases.find((u) => u.id === d.use_case_id);
                return (
                  <li key={d.id} className="rounded-[10px] border border-line bg-surface p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-[10.5px] tracking-wide text-muted uppercase">{DEMO_STATUS_LABELS[d.status]}</span>
                      {d.estimated_effort_min_days !== null && (
                        <span className="font-mono text-[11px] text-faint">
                          {d.estimated_effort_min_days}–{d.estimated_effort_max_days} j (estimation)
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-[14.5px] font-medium">{d.title}</p>
                    {uc && <p className="mt-0.5 text-[12.5px] text-muted">{labelOf(c.tax, "business_process", uc.business_process) ?? uc.company}</p>}
                  </li>
                );
              })}
            </ul>
            <Link href="/demos" className="btn mt-5">
              Tous les démonstrateurs <ArrowUpRight size={14} />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

function SectionHead({ id, eyebrow, title, href, cta }: { id: string; eyebrow: string; title: string; href: string; cta: string }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 id={id} className="mt-2 text-[24px] font-semibold tracking-tight">
          {title}
        </h2>
      </div>
      <Link href={href} className="inline-flex items-center gap-1 text-[13.5px] text-ink-2 hover:text-ink hover:underline">
        {cta} <ArrowUpRight size={14} />
      </Link>
    </div>
  );
}
