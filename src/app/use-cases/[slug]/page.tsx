import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { getPublicCatalog, getPublicUseCase } from "@/lib/data/catalog";
import { similarUseCases } from "@/lib/data/similar";
import { presalesSummary } from "@/lib/presales";
import { env } from "@/lib/env";
import { labelOf } from "@/lib/taxonomy";
import {
  COMPANY_SIZE_LABELS,
  DEMO_STATUS_LABELS,
  EVIDENCE_LABELS,
  LEVEL_LABELS,
  POTENTIAL_LABELS,
  SOURCE_TYPE_LABELS,
} from "@/lib/schema";
import { EvidenceBadge, formatDate, type InfoNature, KpiFigure, MaturityMeter, NatureTag, SyntheticBadge } from "@/components/badges";
import { DetailActions } from "@/components/detail-actions";

export const revalidate = 300;

export async function generateStaticParams() {
  const c = await getPublicCatalog();
  return c.useCases.slice(0, 200).map((u) => ({ slug: u.slug }));
}

export async function generateMetadata({ params }: PageProps<"/use-cases/[slug]">): Promise<Metadata> {
  const r = await getPublicUseCase((await params).slug);
  return { title: r ? `${r.uc.title} — ${r.uc.company}` : "Fiche introuvable" };
}

export default async function UseCasePage({ params }: PageProps<"/use-cases/[slug]">) {
  const r = await getPublicUseCase((await params).slug);
  if (!r) notFound();
  const { uc, catalog: c } = r;
  const sources = c.sources.filter((s) => s.use_case_id === uc.id);
  const demos = c.demos.filter((d) => d.use_case_id === uc.id);
  const similar = similarUseCases(uc, c);
  const label = (cat: "industry" | "business_function" | "business_process", v: string | null) => labelOf(c.tax, cat, v);
  const summary = presalesSummary(uc, sources, { siteUrl: env.siteUrl, label });
  const resultNature: InfoNature = uc.primary_kpi_claim === "documented" ? "documented" : uc.primary_kpi_claim === "estimated" ? "estimate" : "declared";
  const synthetic = uc.reference_type === "synthetic";

  const nav = [
    ["synthese", "Synthèse"],
    ["avant-apres", "Avant / après"],
    ["solution", "Solution"],
    ["valeur", "Valeur"],
    ["faisabilite", "Faisabilité"],
    ["transposition", "Transposition"],
    ["demonstrateur", "Démonstrateur"],
    ["opportunites", "Opportunités"],
    ["sources", "Sources"],
    ["similaires", "Cas similaires"],
  ];

  return (
    <article className="mx-auto max-w-[1240px] px-5 pt-6 md:px-8">
      <Link href="/use-cases" className="no-print inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
        <ArrowLeft size={14} /> Catalogue
      </Link>

      <header className="mt-6 border-b border-line pb-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-muted">
          <span className="font-medium text-ink-2">{uc.company}</span>
          {[label("industry", uc.industry), label("business_function", uc.business_function), uc.country, uc.company_size && COMPANY_SIZE_LABELS[uc.company_size]]
            .filter(Boolean)
            .map((x) => (
              <span key={x as string}>· {x}</span>
            ))}
          {synthetic && <SyntheticBadge />}
        </div>
        <h1 className="mt-3 max-w-4xl text-[32px] leading-[1.12] font-semibold tracking-[-0.02em] text-balance md:text-[40px]">{uc.title}</h1>
        <p className="mt-4 max-w-3xl text-[16.5px] leading-relaxed text-ink-2">{uc.short_description}</p>
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <EvidenceBadge level={uc.evidence_level} />
          <MaturityMeter maturity={uc.maturity} />
          <span className="font-mono text-[11.5px] text-muted">
            Publiée le {formatDate(uc.published_at)} · vérifiée le {formatDate(uc.last_verified_at)}
          </span>
        </div>
        {synthetic && (
          <p className="mt-4 max-w-3xl rounded-md border border-dashed border-line-strong px-3 py-2 text-[13px] text-muted">
            Fiche fictive du jeu de démonstration. Entreprise, chiffres et sources sont inventés pour tester l&apos;application : ne pas citer.
          </p>
        )}
        <div className="mt-6">
          <DetailActions id={uc.id} summary={summary} />
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 py-10 lg:grid-cols-[180px_minmax(0,1fr)]">
        <nav aria-label="Sections de la fiche" className="no-print hidden lg:block">
          <ol className="sticky top-20 space-y-1 border-l border-line text-[13px]">
            {nav.map(([id, l], i) => (
              <li key={id}>
                <a href={`#${id}`} className="-ml-px block border-l border-transparent py-1 pl-3 text-muted hover:border-ink hover:text-ink">
                  <span className="mr-1.5 font-mono text-[10.5px] text-faint">{String.fromCharCode(65 + i)}</span>
                  {l}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <div className="min-w-0 space-y-14">
          <Section id="synthese" letter="A" title="Synthèse exécutive">
            <div className="grid gap-8 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <dl className="space-y-4 text-[14.5px] leading-relaxed">
                <Def term="Problème">{uc.business_problem}</Def>
                <Def term="Solution">{uc.solution}</Def>
                {uc.deployment_scope && <Def term="Périmètre">{uc.deployment_scope}</Def>}
              </dl>
              <div className="rounded-[10px] border border-line bg-surface p-5">
                <p className="eyebrow mb-3">Résultat principal</p>
                <KpiFigure size="lg" value={uc.primary_kpi_value} label={uc.primary_kpi_label} type={uc.primary_kpi_type} claim={uc.primary_kpi_claim} />
                {uc.primary_kpi_type === "volume_processed" && (
                  <p className="mt-3 text-[12px] leading-snug text-warn">Ce chiffre est un volume traité. Il ne mesure pas un gain de productivité.</p>
                )}
                {uc.primary_kpi_type === "time_saving" && (
                  <p className="mt-3 text-[12px] leading-snug text-muted">Un gain de temps ne vaut pas économie financière certaine.</p>
                )}
              </div>
            </div>
          </Section>

          <Section id="avant-apres" letter="B" title="Avant / après">
            <div className="grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
              <div className="rounded-[10px] border border-line p-5">
                <p className="eyebrow">Avant</p>
                <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{uc.previous_process ?? <Missing />}</p>
              </div>
              <div className="hidden items-center md:flex" aria-hidden>
                <ArrowRight size={18} className="text-faint" />
              </div>
              <div className="rounded-[10px] border border-olive/30 bg-olive-soft/50 p-5">
                <p className="eyebrow text-olive">Après</p>
                <p className="mt-2 text-[14.5px] leading-relaxed text-ink">{uc.solution}</p>
              </div>
            </div>
          </Section>

          <Section id="solution" letter="C" title="Solution déployée">
            <dl className="grid gap-x-10 gap-y-5 text-[14.5px] leading-relaxed md:grid-cols-2">
              <Def term="Rôle spécifique de l'IA" className="md:col-span-2">{uc.ai_role ?? <Missing />}</Def>
              <Def term="Technologies">
                <ul className="flex flex-wrap gap-1.5">
                  {uc.ai_technologies.map((t) => (
                    <li key={t} className="chip">{labelOf(c.tax, "ai_technology", t)}</li>
                  ))}
                </ul>
              </Def>
              <Def term="Éditeurs et prestataires">{uc.vendors.length ? uc.vendors.join(", ") : <Missing />}</Def>
              <Def term="Date de déploiement">{uc.deployment_date ? formatDate(uc.deployment_date, "long") : <Missing />}</Def>
              <Def term="Processus">{label("business_process", uc.business_process) ?? <Missing />}</Def>
            </dl>
          </Section>

          <Section id="valeur" letter="D" title="Valeur documentée" aside={<NatureTag nature={uc.primary_kpi_value ? resultNature : "missing"} />}>
            <dl className="grid gap-x-10 gap-y-5 text-[14.5px] leading-relaxed md:grid-cols-2">
              <Def term="Indicateur">{uc.primary_kpi_label ? `${uc.primary_kpi_label} : ${uc.primary_kpi_value ?? "—"}` : <Missing />}</Def>
              <Def term="Situation de référence (baseline)">{uc.baseline ?? <Missing />}</Def>
              <Def term="Période de mesure">{uc.measurement_period ?? <Missing />}</Def>
              <Def term="Périmètre de mesure">{uc.measurement_scope ?? <Missing />}</Def>
              <Def term="Bénéfices rapportés" className="md:col-span-2">
                {uc.documented_benefits.length ? <Bullets items={uc.documented_benefits} /> : <Missing />}
              </Def>
              <Def term="Coûts documentés">{uc.documented_costs ?? <Missing />}</Def>
              <Def term="ROI financier">{uc.documented_roi ?? <Missing text="Non établi par les sources" />}</Def>
            </dl>
          </Section>

          <Section id="faisabilite" letter="E" title="Faisabilité">
            <dl className="grid gap-x-10 gap-y-5 text-[14.5px] leading-relaxed md:grid-cols-2">
              <Def term="Données nécessaires">{uc.data_requirements ?? <Missing />}</Def>
              <Def term="Qualité de données requise">{uc.data_quality_requirements ?? <Missing />}</Def>
              <Def term="Intégration SI">{uc.integration_requirements ?? <Missing />}</Def>
              <Def term="Complexité">{uc.complexity ? LEVEL_LABELS[uc.complexity] : <Missing />}</Def>
              <Def term="Risques">{uc.risks.length ? <Bullets items={uc.risks} /> : <Missing />}</Def>
              <Def term="Conditions de réussite">{uc.success_factors.length ? <Bullets items={uc.success_factors} /> : <Missing />}</Def>
            </dl>
          </Section>

          <Section id="transposition" letter="F" title="Transposition chez un client" aside={<NatureTag nature="hypothesis" />}>
            <p className="max-w-3xl text-[14px] text-muted">
              Les éléments ci-dessous sont des pistes de qualification. Ils ne garantissent pas des résultats comparables.
            </p>
            {uc.qualification_questions.length ? (
              <ol className="mt-4 space-y-2.5">
                {uc.qualification_questions.map((q, i) => (
                  <li key={q} className="flex gap-3 text-[14.5px] leading-relaxed">
                    <span className="font-mono text-[12px] text-faint tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                    {q}
                  </li>
                ))}
              </ol>
            ) : (
              <Missing />
            )}
            <p className="mt-5 text-[13px] text-muted">
              Applicable de préférence à : {[label("industry", uc.industry), uc.company_size && COMPANY_SIZE_LABELS[uc.company_size]].filter(Boolean).join(", ") || "contexte non précisé"} ·
              potentiel commercial {uc.commercial_potential ? POTENTIAL_LABELS[uc.commercial_potential].toLowerCase() : "non évalué"}.
            </p>
          </Section>

          <Section id="demonstrateur" letter="G" title="Démonstrateur" aside={demos.length ? <NatureTag nature="estimate" /> : undefined}>
            {demos.length === 0 ? (
              <p className="text-[14px] text-muted">
                Aucun démonstrateur identifié. Potentiel de démonstration : {uc.demo_potential ? POTENTIAL_LABELS[uc.demo_potential].toLowerCase() : "non évalué"}.
              </p>
            ) : (
              demos.map((d) => (
                <div key={d.id} className="rounded-[10px] border border-line bg-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[16px] font-medium">{d.title}</h3>
                    <span className="font-mono text-[11px] tracking-wide text-muted uppercase">{DEMO_STATUS_LABELS[d.status]}</span>
                  </div>
                  <dl className="mt-4 grid gap-x-10 gap-y-4 text-[14px] leading-relaxed md:grid-cols-2">
                    <Def term="Scénario">{d.demo_scenario ?? <Missing />}</Def>
                    <Def term="Données synthétiques nécessaires">{d.synthetic_data_requirements ?? <Missing />}</Def>
                    <Def term="Effort estimé">
                      {d.estimated_effort_min_days !== null ? `${d.estimated_effort_min_days} à ${d.estimated_effort_max_days} jours (estimation)` : <Missing />}
                    </Def>
                    <Def term="Limites">{d.limitations ?? <Missing />}</Def>
                  </dl>
                  {d.demo_url && (
                    <a href={d.demo_url} target="_blank" rel="noopener noreferrer" className="btn mt-4">
                      Ouvrir le démonstrateur <ExternalLink size={14} />
                    </a>
                  )}
                </div>
              ))
            )}
          </Section>

          <Section id="opportunites" letter="H" title="Opportunités de conseil" aside={<NatureTag nature="hypothesis" />}>
            {uc.consulting_opportunities.length ? <Bullets items={uc.consulting_opportunities} /> : <Missing />}
          </Section>

          <Section id="sources" letter="I" title="Sources et niveau de preuve">
            <div className="rounded-[10px] border border-line p-5">
              <div className="flex flex-wrap items-center gap-3">
                <EvidenceBadge level={uc.evidence_level} />
                <span className="text-[13.5px] text-ink-2">{EVIDENCE_LABELS[uc.evidence_level].description}</span>
              </div>
              {uc.evidence_limitations && (
                <p className="mt-3 text-[13.5px] leading-relaxed text-muted">
                  <span className="font-medium text-ink-2">Limites : </span>
                  {uc.evidence_limitations}
                </p>
              )}
              <p className="mt-2 font-mono text-[11px] text-faint">Dernière vérification : {formatDate(uc.last_verified_at)}</p>
            </div>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {sources.length === 0 && <li className="py-3 text-[14px] text-muted">Aucune source enregistrée.</li>}
              {sources.map((s) => (
                <li key={s.id} className="grid gap-1 py-3.5 md:grid-cols-[minmax(0,1fr)_auto] md:gap-6">
                  <div>
                    {s.source_url ? (
                      <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="text-[14.5px] font-medium underline decoration-line-strong hover:decoration-ink">
                        {s.source_title}
                      </a>
                    ) : (
                      <span className="text-[14.5px] font-medium">{s.source_title}</span>
                    )}
                    <p className="mt-0.5 text-[12.5px] text-muted">
                      {[s.publisher, SOURCE_TYPE_LABELS[s.source_type], s.publication_date && `publiée ${formatDate(s.publication_date)}`].filter(Boolean).join(" · ")}
                    </p>
                    {s.supported_claims && <p className="mt-1 text-[13px] text-ink-2">Étaye : {s.supported_claims}</p>}
                  </div>
                  <div className="flex items-start gap-2 md:justify-end">
                    {s.evidence_level && <EvidenceBadge level={s.evidence_level} compact />}
                    <span className="font-mono text-[11px] text-faint">vérifiée {formatDate(s.verification_date)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          <Section id="similaires" letter="J" title="Cas similaires" className="no-print">
            <ul className="grid gap-3 sm:grid-cols-2">
              {similar.map(({ uc: o, why }) => (
                <li key={o.id}>
                  <Link href={`/use-cases/${o.slug}`} className="block h-full rounded-[10px] border border-line bg-surface p-4 hover:border-line-strong">
                    <p className="text-[12px] text-muted">{o.company} · {why}</p>
                    <p className="mt-1 text-[14.5px] font-medium leading-snug">{o.title}</p>
                    {o.primary_kpi_value && (
                      <p className="mt-2 text-[13px] text-ink-2">
                        <span className="font-semibold">{o.primary_kpi_value}</span> · {o.primary_kpi_label}
                      </p>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>

          <p className="print-only text-[9pt] text-muted">
            Imprimé depuis AI Use Case Library — {env.siteUrl}/use-cases/{uc.slug}. Référence publique : ne pas présenter comme une mission réalisée par le cabinet.
          </p>
        </div>
      </div>
    </article>
  );
}

function Section({ id, letter, title, aside, children, className }: { id: string; letter: string; title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className={`scroll-mt-20 ${className ?? ""}`}>
      <div className="mb-5 flex flex-wrap items-center gap-3 border-b border-line pb-3">
        <span className="font-mono text-[12px] text-faint">{letter}</span>
        <h2 id={`${id}-t`} className="text-[19px] font-semibold tracking-tight">
          {title}
        </h2>
        {aside && <span className="ml-auto">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Def({ term, children, className }: { term: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="eyebrow mb-1">{term}</dt>
      <dd className="text-ink-2">{children}</dd>
    </div>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul className="space-y-1.5">
      {items.map((b) => (
        <li key={b} className="flex gap-2.5 text-[14.5px] leading-relaxed text-ink-2">
          <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 bg-olive" />
          {b}
        </li>
      ))}
    </ul>
  );
}

function Missing({ text = "Information non disponible" }: { text?: string }) {
  return <span className="text-[13.5px] text-faint italic">{text}</span>;
}
