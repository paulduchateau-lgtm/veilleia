import { clsx } from "clsx";
import {
  CLAIM_LABELS,
  type ClaimNature,
  EVIDENCE_LABELS,
  type EvidenceLevel,
  KPI_TYPE_LABELS,
  type KpiType,
  type Maturity,
  MATURITY_LABELS,
} from "@/lib/schema";

const EVIDENCE_STYLE: Record<EvidenceLevel, string> = {
  A: "bg-olive text-paper border-olive",
  B: "bg-olive-soft text-olive border-olive/30",
  C: "bg-surface text-ink-2 border-line-strong",
  D: "bg-warn-soft text-warn border-warn/30",
};

export function EvidenceBadge({ level, compact = false }: { level: EvidenceLevel; compact?: boolean }) {
  const e = EVIDENCE_LABELS[level];
  return (
    <span
      title={`Niveau de preuve ${level} — ${e.description}`}
      className={clsx(
        "inline-flex h-6 items-center gap-1.5 rounded-[5px] border px-1.5 text-[11.5px] font-medium whitespace-nowrap",
        EVIDENCE_STYLE[level],
      )}
    >
      <span className="font-mono text-[11px] font-semibold">{level}</span>
      {!compact && <span>{e.label}</span>}
      <span className="sr-only">Niveau de preuve {level} : {e.label}</span>
    </span>
  );
}

const MATURITY_STEPS: Maturity[] = ["experimentation", "pilot", "production_limited", "production_industrialized", "scaled"];

export function MaturityMeter({ maturity }: { maturity: Maturity | null }) {
  if (!maturity) return <span className="text-[12px] text-faint">Maturité non précisée</span>;
  const idx = MATURITY_STEPS.indexOf(maturity);
  return (
    <span className="inline-flex items-center gap-2 text-[12px] text-ink-2" title={MATURITY_LABELS[maturity]}>
      <span aria-hidden className="flex gap-[3px]">
        {MATURITY_STEPS.map((m, i) => (
          <span
            key={m}
            className={clsx("h-2.5 w-[5px] rounded-[1px]", i <= idx ? (idx <= 1 ? "bg-warn" : "bg-olive") : "bg-line-strong/60")}
          />
        ))}
      </span>
      {MATURITY_LABELS[maturity]}
    </span>
  );
}

export function SyntheticBadge({ className }: { className?: string }) {
  return (
    <span
      title="Fiche fictive du jeu de démonstration : ne pas citer comme référence."
      className={clsx(
        "inline-flex h-5 items-center rounded-[4px] border border-dashed border-line-strong px-1.5 font-mono text-[10px] tracking-wide text-muted uppercase",
        className,
      )}
    >
      Synthétique
    </span>
  );
}

const CLAIM_STYLE: Record<ClaimNature, string> = {
  documented: "text-olive",
  declared: "text-ink-2",
  estimated: "text-warn",
};

/** Chiffre clé + qualification exacte (type d'indicateur, nature de l'affirmation). */
export function KpiFigure({
  value,
  label,
  type,
  claim,
  size = "md",
}: {
  value: string | null;
  label: string | null;
  type: KpiType | null;
  claim: ClaimNature | null;
  size?: "md" | "lg";
}) {
  if (!value) {
    return (
      <div className="text-[12.5px] text-faint">
        <span className="font-mono">—</span> Aucun chiffre clé documenté
      </div>
    );
  }
  return (
    <div>
      <div className={clsx("font-semibold tracking-tight text-ink tabular-nums", size === "lg" ? "text-[34px] leading-none" : "text-[22px] leading-tight")}>
        {value}
      </div>
      {label && <div className="mt-1 text-[12.5px] leading-snug text-ink-2">{label}</div>}
      <div className="mt-1 flex flex-wrap gap-x-2 font-mono text-[10.5px] tracking-wide uppercase">
        {type && <span className={clsx(type === "volume_processed" ? "text-warn" : "text-muted")}>{KPI_TYPE_LABELS[type]}</span>}
        {claim && <span className={CLAIM_STYLE[claim]}>· {CLAIM_LABELS[claim]}</span>}
      </div>
    </div>
  );
}

/** Étiquette de nature d'information (fait documenté, déclaré, hypothèse, estimation, non disponible). */
export type InfoNature = "documented" | "declared" | "hypothesis" | "estimate" | "missing";
const NATURE: Record<InfoNature, { label: string; cls: string }> = {
  documented: { label: "Fait documenté", cls: "border-olive/40 text-olive bg-olive-soft" },
  declared: { label: "Résultat déclaré", cls: "border-line-strong text-ink-2 bg-surface" },
  hypothesis: { label: "Hypothèse de transposition", cls: "border-dashed border-line-strong text-muted bg-transparent" },
  estimate: { label: "Estimation de charge", cls: "border-warn/30 text-warn bg-warn-soft" },
  missing: { label: "Non disponible", cls: "border-line text-faint bg-transparent" },
};

export function NatureTag({ nature }: { nature: InfoNature }) {
  const n = NATURE[nature];
  return (
    <span className={clsx("inline-flex h-5 items-center rounded-[4px] border px-1.5 font-mono text-[10px] tracking-wide uppercase", n.cls)}>
      {n.label}
    </span>
  );
}

export function formatDate(d: string | null | undefined, style: "medium" | "long" = "medium"): string {
  if (!d) return "—";
  const date = new Date(d.length === 7 ? `${d}-01` : d);
  if (Number.isNaN(date.getTime())) return d;
  if (d.length === 7) return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(date);
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: style }).format(date);
}
