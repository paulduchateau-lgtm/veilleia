"use client";

import { useState } from "react";
import { Check, ClipboardCopy, Download, Link2, Printer } from "lucide-react";
import { AddToCollection } from "./add-to-collection";

export function DetailActions({ id, summary }: { id: string; summary: string }) {
  const [copied, setCopied] = useState<"link" | "summary" | null>(null);
  const copy = async (what: "link" | "summary") => {
    await navigator.clipboard.writeText(what === "link" ? window.location.href.split("?")[0] : summary);
    setCopied(what);
    setTimeout(() => setCopied(null), 1800);
  };
  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <AddToCollection ids={[id]} />
      <button type="button" className="btn" onClick={() => copy("summary")}>
        {copied === "summary" ? <Check size={15} /> : <ClipboardCopy size={15} />}
        {copied === "summary" ? "Synthèse copiée" : "Copier la synthèse avant-vente"}
      </button>
      <button type="button" className="btn" onClick={() => copy("link")}>
        {copied === "link" ? <Check size={15} /> : <Link2 size={15} />}
        {copied === "link" ? "Lien copié" : "Copier le lien"}
      </button>
      <button type="button" className="btn" onClick={() => window.print()}>
        <Printer size={15} /> Imprimer
      </button>
      <a className="btn btn-ghost" href={`/api/export?format=json&ids=${id}`} title="Export JSON versionné (SharePoint)">
        <Download size={15} /> JSON
      </a>
      <a className="btn btn-ghost" href={`/api/export?format=csv&ids=${id}`} title="Export CSV compatible Microsoft Lists">
        <Download size={15} /> CSV
      </a>
    </div>
  );
}
