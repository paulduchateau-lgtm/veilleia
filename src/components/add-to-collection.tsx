"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FolderPlus, Plus } from "lucide-react";
import { clsx } from "clsx";
import { useCollections } from "@/lib/collections";

/** Ajout d'une ou plusieurs fiches à une sélection locale (popover accessible au clavier). */
export function AddToCollection({
  ids,
  label = "Ajouter à une sélection",
  compact = false,
  onDone,
}: {
  ids: string[];
  label?: string;
  compact?: boolean;
  onDone?: () => void;
}) {
  const { collections, create, toggle, addMany } = useCollections();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const single = ids.length === 1 ? ids[0] : null;
  const inAny = single ? collections.some((c) => c.items.includes(single)) : false;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={clsx(compact ? "btn btn-ghost h-8 px-2" : "btn", inAny && "text-olive")}
        title={label}
      >
        {inAny ? <Check size={15} /> : <FolderPlus size={15} />}
        <span className={compact ? "sr-only" : ""}>{inAny ? "Dans une sélection" : label}</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Choisir une sélection"
          className="animate-fade-in absolute right-0 z-40 mt-1.5 w-72 rounded-lg border border-line-strong bg-surface p-2 shadow-[0_8px_30px_rgba(20,20,18,0.08)]"
        >
          <p className="px-2 pt-1 pb-2 text-[11.5px] text-muted">
            Stockées dans ce navigateur uniquement. N&apos;utilisez pas de nom de client.
          </p>
          <ul className="max-h-56 overflow-auto">
            {collections.length === 0 && <li className="px-2 py-1.5 text-[13px] text-faint">Aucune sélection pour l&apos;instant.</li>}
            {collections.map((c) => {
              const checked = single ? c.items.includes(single) : false;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13.5px] hover:bg-paper-2"
                    onClick={() => {
                      if (single) toggle(c.id, single);
                      else {
                        addMany(c.id, ids);
                        setOpen(false);
                        onDone?.();
                      }
                    }}
                  >
                    <span className={clsx("grid h-4 w-4 place-items-center rounded-[3px] border", checked ? "border-olive bg-olive text-paper" : "border-line-strong")}>
                      {checked && <Check size={11} />}
                    </span>
                    <span className="flex-1 truncate">{c.name}</span>
                    <span className="font-mono text-[11px] text-faint">{c.items.length}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <form
            className="mt-1 flex gap-1.5 border-t border-line pt-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              const c = create(name);
              addMany(c.id, ids);
              setName("");
              onDone?.();
            }}
          >
            <label className="sr-only" htmlFor="new-collection">Nouvelle sélection</label>
            <input
              id="new-collection"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex. RDV directeur supply chain"
              maxLength={80}
              className="h-8 min-w-0 flex-1 rounded-md border border-line bg-paper px-2 text-[13px] placeholder:text-faint"
            />
            <button type="submit" className="btn h-8 px-2" aria-label="Créer la sélection">
              <Plus size={14} />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
