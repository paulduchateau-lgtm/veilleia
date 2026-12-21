/**
 * Newsletter HTML autonome, compatible Outlook (tableaux, styles en ligne, 680 px, aucune image
 * distante, aucun JavaScript). Porte d'entrée vers le catalogue : 5 références maximum.
 */
import type { Demo, Edition, UseCase } from "./schema";
import { CLAIM_LABELS, EVIDENCE_LABELS, KPI_TYPE_LABELS } from "./schema";

const esc = (s: string | null | undefined) =>
  (s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const INK = "#151513";
const MUTED = "#66655d";
const LINE = "#e2e0d7";
const OLIVE = "#4f5d1c";
const PAPER = "#f6f5f0";
const FONT = "font-family:Segoe UI,Helvetica,Arial,sans-serif;";

function editionNumber(e: Edition) {
  const m = e.id.match(/(\d{4})-(\d{1,2})$/);
  return m ? `S${m[2]} · ${m[1]}` : e.id;
}

export function renderNewsletter(opts: { edition: Edition; useCases: UseCase[]; demos: Demo[]; siteUrl: string }): string {
  const { edition: e, siteUrl } = opts;
  const refs = e.use_case_ids.map((id) => opts.useCases.find((u) => u.id === id)).filter((u): u is UseCase => !!u).slice(0, 5);
  const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(new Date(e.edition_date));
  const synthetic = refs.some((r) => r.reference_type === "synthetic");

  const p = (text: string, style = "") => `<p style="margin:0 0 12px 0;${FONT}font-size:15px;line-height:22px;color:${INK};${style}">${text}</p>`;
  const h2 = (text: string) =>
    `<tr><td style="padding:28px 32px 8px 32px;"><p style="margin:0;${FONT}font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${MUTED};">${esc(text)}</p></td></tr>`;
  const list = (items: string[]) =>
    items.length
      ? `<tr><td style="padding:4px 32px 0 32px;">${items.map((i) => p(`&#9632;&nbsp; ${esc(i)}`, `font-size:14px;line-height:21px;`)).join("")}</td></tr>`
      : "";

  const refRows = refs
    .map((u) => {
      const link = `${siteUrl}/use-cases/${u.slug}`;
      const kpi = u.primary_kpi_value
        ? `<p style="margin:10px 0 0 0;${FONT}font-size:22px;line-height:26px;font-weight:bold;color:${INK};">${esc(u.primary_kpi_value)}</p>
           <p style="margin:2px 0 0 0;${FONT}font-size:13px;line-height:18px;color:${INK};">${esc(u.primary_kpi_label)}</p>
           <p style="margin:2px 0 0 0;${FONT}font-size:11px;line-height:16px;color:${MUTED};text-transform:uppercase;letter-spacing:0.5px;">${esc(
             [u.primary_kpi_type && KPI_TYPE_LABELS[u.primary_kpi_type], u.primary_kpi_claim && CLAIM_LABELS[u.primary_kpi_claim]].filter(Boolean).join(" · "),
           )}</p>`
        : `<p style="margin:10px 0 0 0;${FONT}font-size:13px;color:${MUTED};">Aucun chiffre clé documenté</p>`;
      return `<tr><td style="padding:0 32px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${LINE};">
          <tr><td style="padding:18px 0;">
            <p style="margin:0;${FONT}font-size:12px;line-height:16px;color:${MUTED};">${esc(u.company)}${u.reference_type === "synthetic" ? " &middot; FICHE SYNTHÉTIQUE" : ""}</p>
            <p style="margin:4px 0 0 0;${FONT}font-size:17px;line-height:23px;font-weight:bold;"><a href="${esc(link)}" style="color:${INK};text-decoration:none;">${esc(u.title)}</a></p>
            <p style="margin:6px 0 0 0;${FONT}font-size:14px;line-height:21px;color:${INK};">${esc(u.business_problem.length > 240 ? `${u.business_problem.slice(0, 237)}…` : u.business_problem)}</p>
            ${kpi}
            <p style="margin:10px 0 0 0;${FONT}font-size:12px;line-height:16px;color:${OLIVE};">Preuve ${u.evidence_level} &middot; ${esc(EVIDENCE_LABELS[u.evidence_level].label)} &nbsp;&nbsp;<a href="${esc(link)}" style="color:${OLIVE};">Lire la fiche &rarr;</a></p>
          </td></tr>
        </table></td></tr>`;
    })
    .join("");

  const demoTitles = e.demo_priorities.length ? e.demo_priorities : opts.demos.filter((d) => e.use_case_ids.includes(d.use_case_id)).map((d) => d.title);

  return `<!DOCTYPE html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge">
<title>${esc(e.title)}</title>
<!--[if mso]><style>table,td,p,a{font-family:Segoe UI,Arial,sans-serif !important;}</style><![endif]-->
</head>
<body style="margin:0;padding:0;background:${PAPER};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="680" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:680px;background:#ffffff;border:1px solid ${LINE};">
  <tr><td style="padding:28px 32px 0 32px;">
    <p style="margin:0;${FONT}font-size:12px;color:${MUTED};">AI Use Case Library &middot; Veille hebdomadaire &middot; ${esc(editionNumber(e))} &middot; ${esc(date)}</p>
    <p style="margin:10px 0 0 0;${FONT}font-size:26px;line-height:32px;font-weight:bold;color:${INK};">${esc(e.title)}</p>
  </td></tr>
  <tr><td style="padding:16px 32px 0 32px;">${p(esc(e.executive_summary))}</td></tr>
  ${synthetic ? `<tr><td style="padding:0 32px;">${p("Cette édition contient des fiches synthétiques de démonstration : ne pas les citer comme références.", `font-size:12px;color:${MUTED};`)}</td></tr>` : ""}
  ${h2(`Nouvelles références (${refs.length})`)}
  ${refRows}
  ${h2("Opportunités commerciales")}
  ${list(e.commercial_recommendations)}
  ${h2("Démonstrateurs à prioriser")}
  ${list(demoTitles)}
  <tr><td style="padding:24px 32px 28px 32px;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="background:${INK};padding:12px 20px;"><a href="${esc(siteUrl)}/use-cases" style="${FONT}font-size:14px;color:#ffffff;text-decoration:none;font-weight:bold;">Explorer la bibliothèque complète</a></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:16px 32px 24px 32px;border-top:1px solid ${LINE};">
    ${p(`Limites : ${esc(e.limitations ?? "non précisées")}`, `font-size:12px;line-height:18px;color:${MUTED};`)}
    ${p("Références publiques : ne pas les présenter comme des missions réalisées par notre cabinet. Ne transférez pas ce message à l'extérieur sans relecture.", `font-size:12px;line-height:18px;color:${MUTED};margin:0;`)}
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
