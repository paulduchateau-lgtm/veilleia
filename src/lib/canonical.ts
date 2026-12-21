/**
 * Texte canonique d'une fiche, encodé en embedding.
 * Module pur (aucune dépendance Node) : partagé par le serveur, les scripts et le Web Worker.
 * Toute modification de ce texte change le hash des fiches et déclenche leur ré-encodage.
 */
import type { UseCase } from "./schema";
import type { TaxonomyIndex } from "./taxonomy";
import { labelOf } from "./taxonomy";

export const CANONICAL_VERSION = "v1";

/** Modèle d'embeddings multilingue (FR/EN), exécuté localement via Transformers.js. */
export const EMBEDDING_MODEL = "Xenova/multilingual-e5-small";
export const EMBEDDING_DIM = 384;
/** Préfixes requis par la famille E5. */
export const E5_QUERY_PREFIX = "query: ";
export const E5_PASSAGE_PREFIX = "passage: ";

export function canonicalText(uc: UseCase, tax: TaxonomyIndex): string {
  const parts: (string | null | undefined)[] = [
    uc.title,
    `Problématique : ${uc.business_problem}`,
    [
      labelOf(tax, "business_function", uc.business_function),
      labelOf(tax, "business_process", uc.business_process),
      labelOf(tax, "industry", uc.industry),
    ]
      .filter(Boolean)
      .join(" · "),
    `Solution : ${uc.solution}`,
    uc.ai_role ? `Rôle de l'IA : ${uc.ai_role}` : null,
    uc.ai_technologies.length
      ? `Technologies : ${uc.ai_technologies.map((t) => labelOf(tax, "ai_technology", t)).join(", ")}`
      : null,
    uc.documented_benefits.length ? `Bénéfices : ${uc.documented_benefits.join(" ; ")}` : null,
    uc.data_requirements ? `Données : ${uc.data_requirements}` : null,
    uc.qualification_questions.length ? `Questions : ${uc.qualification_questions.join(" ")}` : null,
    uc.tags.length ? `Mots-clés : ${uc.tags.join(", ")}` : null,
  ];
  return parts
    .filter((p): p is string => Boolean(p && p.trim()))
    .join("\n")
    .replace(/\s+\n/g, "\n")
    .slice(0, 6000);
}

/** Encodage Float32 ↔ base64 (navigateur et Node). */
export function encodeVector(v: ArrayLike<number>): string {
  const f = Float32Array.from(v);
  const bytes = new Uint8Array(f.buffer);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function decodeVector(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

/** Produit scalaire : les vecteurs sont normalisés, c'est donc la similarité cosinus. */
export function dot(a: Float32Array, b: Float32Array): number {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
}
