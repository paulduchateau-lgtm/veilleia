import type { Metadata } from "next";
import { getCatalog } from "@/lib/data/catalog";
import { isPublic, planEmbeddings } from "@/lib/data/build";
import { env } from "@/lib/env";
import { STATUS_LABELS, USE_CASE_STATUSES } from "@/lib/schema";

export const metadata: Metadata = { title: "Administration" };
export const dynamic = "force-dynamic";

/** État de la synchronisation, en lecture seule (aucun contenu de fiche non publiée n'est affiché). */
export default async function AdminPage() {
  const c = await getCatalog();
  const plan = planEmbeddings(c);
  const counts = USE_CASE_STATUSES.map((s) => ({ s, n: c.useCases.filter((u) => u.status === s).length }));
  const hiddenD = c.useCases.filter((u) => u.status === "published" && u.evidence_level === "D").length;
  const rows: [string, string][] = [
    ["Source de données", c.meta.source === "google_sheets" ? "Google Sheets" : "Jeu synthétique (Google Sheets non configuré)"],
    ["Dernière synchronisation", new Date(c.meta.syncedAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })],
    ["Fiches visibles", String(c.useCases.filter((u) => isPublic(u, { hideSynthetic: env.hideSynthetic })).length)],
    ["Embeddings à jour / à encoder", `${plan.upToDate.length} / ${plan.toEncode.length}`],
    ["Accès", env.accessMode === "password" ? "Mot de passe partagé" : "Ouvert"],
    ["Ingestion", env.ingestSecret ? "Activée (secret configuré)" : "Désactivée"],
    ["Synchronisation manuelle", env.syncSecret ? "Activée (secret configuré)" : "Désactivée"],
  ];
  return (
    <div className="mx-auto max-w-[960px] px-5 pt-8 md:px-8">
      <p className="eyebrow">Administration</p>
      <h1 className="mt-2 text-[30px] font-semibold tracking-tight">État de la bibliothèque</h1>
      <dl className="mt-8 divide-y divide-line border-y border-line">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-1 py-3 md:grid-cols-[260px_1fr]">
            <dt className="text-[13.5px] text-muted">{k}</dt>
            <dd className="text-[14.5px]">{v}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-10 text-[17px] font-semibold">Fiches par statut</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {counts.map(({ s, n }) => (
          <span key={s} className="chip">{STATUS_LABELS[s]} <span className="font-mono text-faint">{n}</span></span>
        ))}
        {hiddenD > 0 && <span className="chip text-warn">Publiées mais masquées (preuve D) <span className="font-mono">{hiddenD}</span></span>}
      </div>
      <h2 className="mt-10 text-[17px] font-semibold">Lignes rejetées à la validation ({c.meta.rejected.length})</h2>
      {c.meta.rejected.length === 0 ? (
        <p className="mt-3 text-[14px] text-muted">Aucune.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line text-[13.5px]">
          {c.meta.rejected.map((r, i) => (
            <li key={i} className="py-2.5">
              <span className="font-mono text-[12px]">{r.sheet} · ligne {r.row > 0 ? r.row : "?"} · {r.id ?? "sans id"}</span>
              <ul className="mt-1 text-muted">{r.issues.map((x) => <li key={x}>{x}</li>)}</ul>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-10 text-[13px] text-muted">
        Synchronisation manuelle : <code className="font-mono">curl -X POST -H &quot;Authorization: Bearer $SYNC_SECRET&quot; {env.siteUrl}/api/sync</code>
      </p>
    </div>
  );
}
