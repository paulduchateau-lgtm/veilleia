"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { clsx } from "clsx";
import { useSearch } from "./search-provider";

/**
 * Champ de recherche en langage naturel. Formulaire sans action réseau : la soumission est
 * interceptée côté client (la requête n'est jamais envoyée au serveur ni placée dans l'URL).
 */
export function SearchBox({
  value,
  onChange,
  onSubmit,
  size = "md",
  autoFocus = false,
  placeholder = "Décrivez la problématique de votre client…",
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit?: (v: string) => void;
  size?: "md" | "lg";
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { ensureStarted } = useSearch();

  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);

  // Hauteur automatique.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  return (
    <form
      role="search"
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(value);
      }}
      className={clsx(
        "group flex items-start gap-3 rounded-xl border border-line-strong bg-surface transition-colors focus-within:border-ink",
        size === "lg" ? "px-5 py-4 shadow-[0_1px_0_rgba(20,20,18,0.04),0_12px_40px_-20px_rgba(20,20,18,0.25)]" : "px-4 py-3",
      )}
    >
      <Search aria-hidden size={size === "lg" ? 20 : 17} className="mt-[3px] shrink-0 text-muted" />
      <label htmlFor="q" className="sr-only">
        Recherche en langage naturel
      </label>
      <textarea
        id="q"
        ref={ref}
        rows={1}
        value={value}
        spellCheck={false}
        autoCorrect="off"
        data-1p-ignore
        data-lpignore="true"
        onFocus={ensureStarted}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSubmit?.(value);
          }
        }}
        placeholder={placeholder}
        maxLength={500}
        className={clsx(
          "min-w-0 flex-1 resize-none bg-transparent leading-snug text-ink outline-none placeholder:text-faint",
          size === "lg" ? "text-[18px]" : "text-[15px]",
        )}
      />
      {value && (
        <button type="button" onClick={() => onChange("")} className="mt-[1px] rounded p-1 text-muted hover:text-ink" aria-label="Effacer la recherche">
          <X size={16} />
        </button>
      )}
      {onSubmit && (
        <button type="submit" className={clsx("btn btn-primary shrink-0", size === "lg" ? "h-9" : "h-8")} aria-label="Rechercher">
          <span className="hidden sm:inline">Rechercher</span>
          <ArrowRight size={15} />
        </button>
      )}
    </form>
  );
}

/** État du moteur local (sémantique chargé, en cours, indisponible). Pas de pourcentage de pertinence. */
export function SearchStatus() {
  const { semantic, ready, semanticEnabled, setSemanticEnabled, error } = useSearch();
  let text: string;
  let tone: "ok" | "wait" | "off" = "wait";
  switch (semantic.status) {
    case "ready":
      text = "Recherche sémantique locale active";
      tone = "ok";
      break;
    case "loading":
      text = `Chargement du modèle local… ${semantic.progress} %`;
      break;
    case "indexing":
      text = `Encodage local des fiches… ${semantic.done}/${semantic.total}`;
      break;
    case "unavailable":
      text = "Modèle local indisponible : recherche textuelle seule";
      tone = "off";
      break;
    case "disabled":
      text = "Recherche textuelle seule (sémantique désactivée)";
      tone = "off";
      break;
    default:
      text = ready ? "Recherche textuelle prête" : "Moteur local : démarre à la première recherche";
  }
  if (error) {
    text = error;
    tone = "off";
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted" aria-live="polite">
      <span className="inline-flex items-center gap-1.5">
        <span className={clsx("h-1.5 w-1.5 rounded-full", tone === "ok" ? "bg-olive" : tone === "wait" ? "animate-pulse bg-lime" : "bg-line-strong")} />
        {text}
      </span>
      <span className="text-faint">· exécutée dans votre navigateur, aucune requête transmise</span>
      <button
        type="button"
        onClick={() => setSemanticEnabled(!semanticEnabled)}
        className="text-faint underline decoration-line-strong underline-offset-2 hover:text-ink"
      >
        {semanticEnabled ? "Désactiver le sémantique" : "Activer le sémantique (≈120 Mo, mis en cache)"}
      </button>
    </div>
  );
}
