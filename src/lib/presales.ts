/**
 * Synthèses texte (avant-vente, sélection) : texte brut copiable dans un e-mail ou une note.
 * Le vocabulaire distingue fait documenté, résultat déclaré et estimation.
 */
import { CLAIM_LABELS, EVIDENCE_LABELS, KPI_TYPE_LABELS, MATURITY_LABELS, type Source, type UseCase } from "./schema";

export interface SummaryContext {
  siteUrl: string;
  label: (category: "industry" | "business_function" | "business_process", v: string | null) => string | null;
}

export function presalesSummary(uc: UseCase, sources: Source[], ctx: SummaryContext): string {
  const lines: string[] = [];
  const synthetic = uc.reference_type === "synthetic";
  lines.push(`${uc.title} — ${uc.company}${synthetic ? " [FICHE SYNTHÉTIQUE, NON CITABLE]" : ""}`);
  const context = [ctx.label("industry", uc.industry), ctx.label("business_function", uc.business_function), uc.country]
    .filter(Boolean)
    .join(" · ");
  if (context) lines.push(context);
  lines.push("");
  lines.push(`Problème : ${uc.business_problem}`);
  lines.push(`Solution : ${uc.solution}`);
  if (uc.primary_kpi_value) {
    const qual = [uc.primary_kpi_type && KPI_TYPE_LABELS[uc.primary_kpi_type], uc.primary_kpi_claim && CLAIM_LABELS[uc.primary_kpi_claim]]
      .filter(Boolean)
      .join(", ");
    lines.push(`Résultat principal : ${uc.primary_kpi_value} — ${uc.primary_kpi_label ?? ""}${qual ? ` (${qual})` : ""}`);
    if (uc.measurement_period || uc.measurement_scope)
      lines.push(`Mesure : ${[uc.measurement_period, uc.measurement_scope].filter(Boolean).join(" ; ")}`);
  } else {
    lines.push("Résultat principal : non documenté");
  }
  if (uc.maturity) lines.push(`Maturité : ${MATURITY_LABELS[uc.maturity]}`);
  lines.push(`Niveau de preuve : ${uc.evidence_level} — ${EVIDENCE_LABELS[uc.evidence_level].label}`);
  if (uc.evidence_limitations) lines.push(`Limites : ${uc.evidence_limitations}`);
  if (uc.qualification_questions.length) {
    lines.push("");
    lines.push("Questions de découverte (hypothèses de transposition) :");
    uc.qualification_questions.slice(0, 5).forEach((q) => lines.push(`- ${q}`));
  }
  const withUrl = sources.filter((s) => s.source_url);
  if (withUrl.length) {
    lines.push("");
    lines.push("Sources :");
    withUrl.forEach((s) => lines.push(`- ${s.source_title}${s.publisher ? ` (${s.publisher})` : ""} : ${s.source_url}`));
  }
  lines.push("");
  lines.push(`Fiche : ${ctx.siteUrl}/use-cases/${uc.slug} · vérifiée le ${uc.last_verified_at ?? "—"}`);
  lines.push("Référence publique : ne pas présenter comme une mission réalisée par notre cabinet.");
  return lines.join("\n");
}
