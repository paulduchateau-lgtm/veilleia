/**
 * Recherche textuelle : normalisation, mots vides, racinisation légère et synonymes métier FR/EN.
 * Module pur, exécuté dans le Web Worker (et dans les tests).
 */
import MiniSearch, { type SearchResult } from "minisearch";
import type { SearchDoc } from "./types";

const STOPWORDS = new Set(
  (
    "a au aux avec ce ces cet cette dans de des du elle en et eux il ils je la le les leur leurs lui ma mais me mes moi mon " +
    "ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous y " +
    "est sont etre avoir ont fait faire comment quel quels quelle quelles quoi plus moins tres sans sous entre chez " +
    "doit doivent peut peuvent cas usage usages ia ai possible possibles cherche chercher je mon client clients " +
    "temps trop perd perdent perdre bon bonne faut besoin passe passent prend prennent beaucoup souvent " +
    "the of and or to in for on with by an is are be how what which my our their from at as it this that"
  ).split(/\s+/),
);

/** Minuscules, sans accents, ponctuation → espace. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’'`]/g, " ")
    .replace(/[^a-z0-9%+]+/g, " ")
    .trim();
}

/** Racinisation légère : pluriels et quelques suffixes français/anglais fréquents. */
export function stem(t: string): string {
  if (t.length <= 3 || /^\d/.test(t)) return t;
  let s = t;
  for (const suf of ["ements", "ement", "ations", "ation", "ings", "ing", "euses", "euse", "eurs", "eur"]) {
    if (s.length - suf.length >= 4 && s.endsWith(suf)) {
      s = s.slice(0, -suf.length);
      break;
    }
  }
  if (s.length > 4 && /(es|s|x)$/.test(s)) s = s.replace(/(es|s|x)$/, "");
  return s;
}

export function tokenize(s: string): string[] {
  return normalize(s)
    .split(/\s+/)
    .filter((t) => t && !STOPWORDS.has(t));
}

/**
 * Groupes de synonymes métier. Chaque expression est normalisée puis racinisée.
 * Un terme de la requête appartenant à un groupe ajoute les autres termes du groupe (poids réduit).
 */
const SYNONYM_GROUPS: string[][] = [
  ["facture", "invoice", "facturation", "billing"],
  ["fournisseur", "supplier", "vendor", "prestataire"],
  ["commande", "order", "bon", "po", "adv"],
  ["ressaisie", "saisie", "encodage", "keying", "retaper", "manuelle", "manual"],
  ["mail", "email", "courriel", "messagerie", "inbox", "boite"],
  ["rapprochement", "matching", "reconciliation", "lettrage", "pointage"],
  ["comptabilite", "comptable", "accounting", "finance", "financier", "financiere"],
  ["cloture", "closing", "arrete"],
  ["ecart", "variance", "anomalie", "deviation"],
  ["maintenance", "panne", "breakdown", "defaillance", "failure", "arret"],
  ["predictive", "predictif", "anticipation", "anticiper", "predire", "prediction"],
  ["qualite", "quality", "defaut", "defect", "conformite", "nonconformite"],
  ["controle", "inspection", "verification", "verifier", "check"],
  ["vision", "image", "camera", "photo", "visuel", "visuelle"],
  ["prevision", "forecast", "forecasting", "prevoir", "demande", "planification"],
  ["stock", "inventaire", "inventory", "approvisionnement", "reappro"],
  ["logistique", "logistics", "transport", "livraison", "delivery", "tournee", "routing", "entrepot"],
  ["recrutement", "recruitment", "cv", "candidat", "candidature", "embauche", "onboarding"],
  ["juridique", "legal", "contrat", "contract", "clause", "avenant"],
  ["reclamation", "ticket", "support", "complaint", "sav", "requete"],
  ["assistant", "chatbot", "copilot", "copilote", "conversationnel"],
  ["documentation", "document", "procedure", "notice", "manuel", "norme", "connaissance", "knowledge"],
  ["achat", "procurement", "purchasing", "acheteur", "sourcing"],
  ["vente", "sales", "commercial", "avant", "prospect", "rendez", "rdv"],
  ["structuree", "unstructured", "libre", "pdf", "scan", "scanne"],
  ["productivite", "productivity", "gain", "efficacite"],
  ["fraude", "fraud", "frais", "expense", "abus"],
  ["transcription", "vocal", "voix", "speech", "dictee", "oral"],
  ["code", "developpement", "developer", "developpeur", "test", "logiciel"],
  ["erp", "sap", "progiciel", "sage", "oracle", "dynamics"],
  ["industrie", "industriel", "usine", "manufacturing", "atelier", "production"],
  ["supply", "chain", "flux", "approvisionnement"],
  ["rh", "hr", "ressources", "humaines", "collaborateur", "salarie"],
  ["client", "customer", "consommateur"],
];

const SYNONYMS: Map<string, Set<string>> = (() => {
  const m = new Map<string, Set<string>>();
  for (const group of SYNONYM_GROUPS) {
    const stems = [...new Set(group.map((g) => stem(normalize(g))))];
    for (const s of stems) {
      const set = m.get(s) ?? new Set<string>();
      stems.forEach((o) => o !== s && set.add(o));
      m.set(s, set);
    }
  }
  return m;
})();

export interface ExpandedQuery {
  /** Termes de la requête (racinisés). */
  terms: string[];
  /** Synonymes ajoutés (racinisés), absents de la requête. */
  synonyms: string[];
}

export function expandQuery(q: string): ExpandedQuery {
  const terms = [...new Set(tokenize(q).map(stem))];
  const syn = new Set<string>();
  for (const t of terms) SYNONYMS.get(t)?.forEach((s) => !terms.includes(s) && syn.add(s));
  return { terms, synonyms: [...syn] };
}

export const TEXT_FIELDS = [
  "title",
  "company",
  "short_description",
  "business_problem",
  "solution",
  "ai_role",
  "tags",
  "technology_labels",
  "vendors",
  "function_label",
  "process_label",
  "industry_label",
] as const;

export const FIELD_LABELS: Record<string, string> = {
  title: "Intitulé",
  company: "Entreprise",
  short_description: "Résumé",
  business_problem: "Problématique",
  solution: "Solution",
  ai_role: "Rôle de l'IA",
  tags: "Mots-clés",
  technology_labels: "Technologie",
  vendors: "Éditeurs",
  function_label: "Fonction",
  process_label: "Processus",
  industry_label: "Secteur",
};

export function buildTextIndex(docs: SearchDoc[]) {
  const ms = new MiniSearch<SearchDoc>({
    idField: "id",
    fields: [...TEXT_FIELDS],
    storeFields: [],
    extractField: (doc, field) => {
      const v = (doc as unknown as Record<string, unknown>)[field];
      return Array.isArray(v) ? v.join(" ") : ((v as string) ?? "");
    },
    tokenize: (s) => normalize(s).split(/\s+/),
    processTerm: (t) => (t && !STOPWORDS.has(t) ? stem(t) : null),
    searchOptions: {
      boost: { title: 3, company: 3, tags: 2, business_problem: 2, technology_labels: 2, process_label: 1.5 },
      prefix: (t) => t.length >= 4,
      fuzzy: (t) => (t.length >= 5 ? 0.2 : false),
      combineWith: "OR",
    },
  });
  ms.addAll(docs);
  return ms;
}

export function textSearch(ms: MiniSearch<SearchDoc>, q: string): SearchResult[] {
  const { terms, synonyms } = expandQuery(q);
  if (!terms.length) return [];
  // Les termes sont déjà normalisés : on désactive tokenize/processTerm de la requête.
  const all = [...terms, ...synonyms];
  const synSet = new Set(synonyms);
  return ms.search(all.join(" "), {
    tokenize: (s) => s.split(" "),
    processTerm: (t) => t,
    boostTerm: (term) => (synSet.has(term) ? 0.35 : 1),
  });
}

/** Raisons lisibles à partir des correspondances MiniSearch (champ → termes). */
export function textReasons(match: SearchResult["match"], doc: SearchDoc, maxFields = 3): string[] {
  const byField = new Map<string, Set<string>>();
  for (const [term, fields] of Object.entries(match)) {
    for (const f of fields) {
      const set = byField.get(f) ?? new Set<string>();
      set.add(term);
      byField.set(f, set);
    }
  }
  const order = ["company", "title", "business_problem", "process_label", "technology_labels", "tags", "function_label", "industry_label", "solution", "ai_role", "vendors", "short_description"];
  const fields = [...byField.keys()].sort((a, b) => order.indexOf(a) - order.indexOf(b)).slice(0, maxFields);
  return fields.map((f) => {
    const value = fieldValue(doc, f);
    if (["company", "process_label", "function_label", "industry_label"].includes(f) && value) {
      return `${FIELD_LABELS[f]} : ${value}`;
    }
    if (f === "technology_labels") {
      const matched = doc.technology_labels.filter((l) => [...byField.get(f)!].some((t) => normalize(l).includes(t.slice(0, 4))));
      return `${FIELD_LABELS[f]} : ${(matched.length ? matched : doc.technology_labels).slice(0, 2).join(", ")}`;
    }
    return `${FIELD_LABELS[f]} : ${highlightTerms(value, byField.get(f)!)}`;
  });
}

function fieldValue(doc: SearchDoc, f: string): string {
  const v = (doc as unknown as Record<string, unknown>)[f];
  return Array.isArray(v) ? v.join(", ") : ((v as string) ?? "");
}

/** Extrait les mots du champ correspondant aux termes (forme d'origine, max 3). */
function highlightTerms(text: string, terms: Set<string>): string {
  const words = text.split(/[\s,;.()«»"]+/).filter(Boolean);
  const found: string[] = [];
  for (const w of words) {
    const s = stem(normalize(w));
    if (!s) continue;
    if ([...terms].some((t) => s === t || s.startsWith(t) || t.startsWith(s))) {
      const lw = w.toLowerCase();
      if (!found.includes(lw)) found.push(lw);
    }
    if (found.length >= 3) break;
  }
  return found.length ? found.map((f) => `« ${f} »`).join(", ") : "termes proches";
}
