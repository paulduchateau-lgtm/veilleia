import type { Metadata } from "next";
import { EVIDENCE_LABELS, type EvidenceLevel } from "@/lib/schema";
import { EvidenceBadge, NatureTag } from "@/components/badges";

export const metadata: Metadata = { title: "Méthodologie et sécurité" };

const FLOWS: { from: string; to: string; what: string; never: string }[] = [
  { from: "Veille hebdomadaire", to: "API d'ingestion", what: "Références publiques au format JSON, secret Bearer", never: "Données client, références internes, URL d'intranet" },
  { from: "API d'ingestion", to: "Google Sheets", what: "Nouvelles fiches, publiées automatiquement après contrôles", never: "Publication d'une fiche de niveau de preuve D" },
  { from: "Google Sheets", to: "Serveur de l'application", what: "Lecture des fiches par compte de service (droits minimaux)", never: "Accès depuis le navigateur" },
  { from: "Serveur", to: "Navigateur", what: "Pages et index public des fiches publiées", never: "Brouillons, fiches à vérifier, secrets" },
  { from: "Hôte du modèle", to: "Navigateur", what: "Fichiers du modèle d'embeddings (une fois, puis cache)", never: "Requête de l'utilisateur" },
  { from: "Navigateur", to: "—", what: "La recherche est calculée localement (Web Worker)", never: "Envoi de la requête, journalisation, analytics" },
  { from: "Bibliothèque", to: "SharePoint (futur)", what: "Exports JSON / CSV des fiches publiées, sens unique", never: "Connexion au tenant depuis l'application, synchronisation retour" },
];

export default function MethodologyPage() {
  return (
    <div className="mx-auto max-w-[960px] px-5 pt-8 md:px-8">
      <p className="eyebrow">Méthodologie</p>
      <h1 className="mt-2 text-[30px] font-semibold tracking-tight">Niveaux de preuve, nature des informations et flux de données</h1>

      <section className="mt-10">
        <h2 className="border-b border-line pb-3 text-[19px] font-semibold tracking-tight">Niveaux de preuve</h2>
        <dl className="mt-4 divide-y divide-line">
          {(Object.keys(EVIDENCE_LABELS) as EvidenceLevel[]).map((l) => (
            <div key={l} className="grid gap-2 py-3.5 md:grid-cols-[200px_1fr]">
              <dt><EvidenceBadge level={l} /></dt>
              <dd className="text-[14.5px] leading-relaxed text-ink-2">{EVIDENCE_LABELS[l].description}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[13.5px] text-muted">Les fiches de niveau D ne sont jamais affichées dans le catalogue, même marquées « publiées ».</p>
      </section>

      <section className="mt-12">
        <h2 className="border-b border-line pb-3 text-[19px] font-semibold tracking-tight">Nature des informations</h2>
        <ul className="mt-4 space-y-3 text-[14.5px] text-ink-2">
          <li className="flex flex-wrap items-center gap-3"><NatureTag nature="documented" /> chiffre établi par une source de niveau A.</li>
          <li className="flex flex-wrap items-center gap-3"><NatureTag nature="declared" /> chiffre communiqué par l&apos;entreprise ou l&apos;éditeur, sans audit.</li>
          <li className="flex flex-wrap items-center gap-3"><NatureTag nature="hypothesis" /> questions et opportunités pour un autre client : rien n&apos;est garanti.</li>
          <li className="flex flex-wrap items-center gap-3"><NatureTag nature="estimate" /> charge d&apos;un démonstrateur ou chiffre extrapolé.</li>
          <li className="flex flex-wrap items-center gap-3"><NatureTag nature="missing" /> champ laissé vide plutôt que complété par supposition.</li>
        </ul>
        <p className="mt-4 text-[13.5px] leading-relaxed text-muted">
          Un volume traité n&apos;est pas un gain de productivité ; un gain de temps n&apos;est pas une économie financière certaine.
          Une référence publique n&apos;est jamais présentée comme une mission réalisée par le cabinet.
        </p>
      </section>

      <section className="mt-12">
        <h2 className="border-b border-line pb-3 text-[19px] font-semibold tracking-tight">Flux de données et frontières de sécurité</h2>
        <p className="mt-4 text-[14.5px] leading-relaxed text-ink-2">
          Cette application ne traite que des connaissances publiques et des données synthétiques. Les diagnostics clients, références internes,
          collections nominatives et suivis d&apos;opportunités relèvent d&apos;un environnement Microsoft sécurisé distinct.
        </p>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line-strong">
                <th className="eyebrow py-2 pr-4 font-normal">De → vers</th>
                <th className="eyebrow py-2 pr-4 font-normal">Ce qui transite</th>
                <th className="eyebrow py-2 font-normal">Ce qui ne transite jamais</th>
              </tr>
            </thead>
            <tbody>
              {FLOWS.map((f) => (
                <tr key={f.from + f.to} className="border-b border-line align-top">
                  <td className="py-3 pr-4 font-medium">{f.from} → {f.to}</td>
                  <td className="py-3 pr-4 text-ink-2">{f.what}</td>
                  <td className="py-3 text-muted">{f.never}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-[13px] text-muted">
          La politique de sécurité du contenu (CSP) du site limite les connexions réseau à l&apos;origine de l&apos;application et à l&apos;hôte du modèle.
          Les sélections sont stockées dans le navigateur, sans synchronisation.
        </p>
      </section>
    </div>
  );
}
