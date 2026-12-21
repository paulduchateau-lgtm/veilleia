import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { getPublicCatalog } from "@/lib/data/catalog";
import { DEMO_STATUS_LABELS, DEMO_STATUSES, POTENTIAL_LABELS } from "@/lib/schema";
import { labelOf } from "@/lib/taxonomy";
import { NatureTag } from "@/components/badges";

export const metadata: Metadata = { title: "Démonstrateurs" };
export const revalidate = 300;

export default async function DemosPage() {
  const c = await getPublicCatalog();
  const order = (s: string) => ["available", "in_development", "to_develop", "to_qualify", "archived"].indexOf(s);
  const demos = [...c.demos].sort((a, b) => order(a.status) - order(b.status));
  const counts = DEMO_STATUSES.map((s) => ({ s, n: demos.filter((d) => d.status === s).length })).filter((x) => x.n);

  return (
    <div className="mx-auto max-w-[1240px] px-5 pt-8 md:px-8">
      <p className="eyebrow">Démonstrateurs</p>
      <h1 className="mt-2 text-[30px] font-semibold tracking-tight">Démonstrateurs associés aux références</h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-2">
        Scénarios métier reproductibles sur données synthétiques, pour montrer un usage en rendez-vous. Les efforts sont des estimations de charge.
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {counts.map(({ s, n }) => (
          <span key={s} className="chip">
            {DEMO_STATUS_LABELS[s]} <span className="font-mono text-faint">{n}</span>
          </span>
        ))}
      </div>

      <div className="mt-8 divide-y divide-line border-y border-line">
        {demos.length === 0 && <p className="py-10 text-center text-muted">Aucun démonstrateur pour l&apos;instant.</p>}
        {demos.map((d) => {
          const uc = c.useCases.find((u) => u.id === d.use_case_id)!;
          return (
            <article key={d.id} className="grid gap-6 py-7 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] tracking-wide text-muted uppercase">{DEMO_STATUS_LABELS[d.status]}</span>
                  {uc.demo_potential && <span className="text-[12px] text-faint">· potentiel de démonstration {POTENTIAL_LABELS[uc.demo_potential].toLowerCase()}</span>}
                </div>
                <h2 className="mt-1.5 text-[19px] font-semibold tracking-tight">{d.title}</h2>
                {d.objective && <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{d.objective}</p>}
                {d.demo_scenario && (
                  <p className="mt-3 text-[14px] leading-relaxed text-ink-2">
                    <span className="eyebrow mr-2">Scénario</span>
                    {d.demo_scenario}
                  </p>
                )}
                <p className="mt-3 text-[13px] text-muted">
                  Cas associé :{" "}
                  <Link href={`/use-cases/${uc.slug}`} className="text-ink underline decoration-line-strong hover:decoration-ink">
                    {uc.title}
                  </Link>{" "}
                  — {uc.company} · {labelOf(c.tax, "business_process", uc.business_process) ?? labelOf(c.tax, "business_function", uc.business_function)}
                </p>
              </div>
              <dl className="space-y-3 text-[13.5px]">
                <div>
                  <dt className="eyebrow flex items-center gap-2">Effort <NatureTag nature="estimate" /></dt>
                  <dd className="mt-1 text-[18px] font-semibold tabular-nums">
                    {d.estimated_effort_min_days !== null ? `${d.estimated_effort_min_days}–${d.estimated_effort_max_days} j` : "—"}
                  </dd>
                </div>
                {d.technical_stack.length > 0 && (
                  <div>
                    <dt className="eyebrow">Technologies</dt>
                    <dd className="mt-1 flex flex-wrap gap-1">
                      {d.technical_stack.map((t) => (
                        <span key={t} className="chip">{t}</span>
                      ))}
                    </dd>
                  </div>
                )}
                {d.reusable_components.length > 0 && (
                  <div>
                    <dt className="eyebrow">Réutilisation</dt>
                    <dd className="mt-1 text-ink-2">{d.reusable_components.join(" · ")}</dd>
                  </div>
                )}
                {d.limitations && (
                  <div>
                    <dt className="eyebrow">Limites</dt>
                    <dd className="mt-1 text-muted">{d.limitations}</dd>
                  </div>
                )}
                {(d.demo_url || d.repository_url) && (
                  <dd className="flex gap-2 pt-1">
                    {d.demo_url && (
                      <a className="btn" href={d.demo_url} target="_blank" rel="noopener noreferrer">
                        Démonstrateur <ExternalLink size={13} />
                      </a>
                    )}
                    {d.repository_url && (
                      <a className="btn btn-ghost" href={d.repository_url} target="_blank" rel="noopener noreferrer">
                        Dépôt <ExternalLink size={13} />
                      </a>
                    )}
                  </dd>
                )}
              </dl>
            </article>
          );
        })}
      </div>
    </div>
  );
}
