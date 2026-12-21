/**
 * Taxonomie par défaut. L'onglet `Taxonomie` du Google Sheets peut ajouter, renommer ou désactiver
 * des valeurs sans modifier le code : les entrées du Sheet priment sur ces valeurs par défaut.
 */
import type { TaxonomyCategory, TaxonomyEntry } from "./schema";

type Seed = [value: string, label: string, description?: string];

const seed = (category: TaxonomyCategory, rows: Seed[]): TaxonomyEntry[] =>
  rows.map(([value, label, description], i) => ({
    category,
    value,
    label,
    parent_value: null,
    description: description ?? null,
    sort_order: i + 1,
    active: true,
  }));

export const DEFAULT_TAXONOMY: TaxonomyEntry[] = [
  ...seed("business_function", [
    ["general_management", "Direction générale"],
    ["finance", "Finance et comptabilité"],
    ["procurement", "Achats"],
    ["sales_admin", "Administration des ventes"],
    ["sales", "Commerce"],
    ["marketing", "Marketing"],
    ["customer_service", "Relation client"],
    ["hr", "Ressources humaines"],
    ["production", "Production"],
    ["maintenance", "Maintenance"],
    ["quality", "Qualité"],
    ["supply_chain", "Supply chain"],
    ["logistics", "Logistique"],
    ["legal_compliance", "Juridique et conformité"],
    ["it", "Systèmes d'information"],
    ["rnd", "Recherche et développement"],
  ]),
  ...seed("business_process", [
    ["order_to_cash", "Order-to-Cash", "De la commande client à l'encaissement"],
    ["procure_to_pay", "Procure-to-Pay", "De l'achat au paiement fournisseur"],
    ["record_to_report", "Record-to-Report", "Comptabilisation, clôture et reporting"],
    ["hire_to_retire", "Hire-to-Retire", "Cycle de vie du collaborateur"],
    ["plan_to_produce", "Plan-to-Produce", "Planification et production"],
    ["service_to_resolution", "Service-to-Resolution", "Traitement des demandes et incidents"],
    ["document_management", "Gestion documentaire"],
    ["knowledge_management", "Gestion des connaissances"],
    ["performance_management", "Pilotage de la performance"],
  ]),
  ...seed("ai_technology", [
    ["genai", "IA générative"],
    ["conversational_assistant", "Assistants conversationnels"],
    ["rag", "RAG", "Génération augmentée par recherche documentaire"],
    ["ai_agents", "Agents IA"],
    ["idp", "Intelligent Document Processing"],
    ["smart_ocr", "OCR intelligent"],
    ["computer_vision", "Computer vision"],
    ["predictive_ml", "Machine learning prédictif"],
    ["optimization", "Optimisation"],
    ["anomaly_detection", "Détection d'anomalies"],
    ["speech_recognition", "Reconnaissance vocale"],
    ["ai_assisted_dev", "Développement assisté par IA"],
  ]),
  ...seed("industry", [
    ["manufacturing", "Industrie manufacturière"],
    ["agrifood", "Agroalimentaire"],
    ["retail", "Distribution et commerce"],
    ["wholesale", "Négoce et distribution B2B"],
    ["banking", "Banque"],
    ["insurance", "Assurance"],
    ["energy_utilities", "Énergie et utilities"],
    ["transport_logistics", "Transport et logistique"],
    ["healthcare", "Santé"],
    ["pharma", "Pharmacie et sciences de la vie"],
    ["public_sector", "Secteur public"],
    ["construction", "BTP et immobilier"],
    ["telecom_media", "Télécoms et médias"],
    ["professional_services", "Services aux entreprises"],
    ["chemicals", "Chimie et matériaux"],
    ["automotive", "Automobile"],
  ]),
];

/** Fusionne la taxonomie du Sheet avec les valeurs par défaut (le Sheet prime). */
export function mergeTaxonomy(fromSheet: TaxonomyEntry[]): TaxonomyEntry[] {
  const key = (e: TaxonomyEntry) => `${e.category}:${e.value}`;
  const map = new Map(DEFAULT_TAXONOMY.map((e) => [key(e), e]));
  for (const e of fromSheet) map.set(key(e), e);
  return [...map.values()].sort(
    (a, b) =>
      a.category.localeCompare(b.category) || (a.sort_order ?? 999) - (b.sort_order ?? 999) || a.label.localeCompare(b.label),
  );
}

export type TaxonomyIndex = Record<TaxonomyCategory, Map<string, TaxonomyEntry>>;

export function indexTaxonomy(entries: TaxonomyEntry[]): TaxonomyIndex {
  const idx = {
    industry: new Map(),
    business_function: new Map(),
    business_process: new Map(),
    ai_technology: new Map(),
  } as TaxonomyIndex;
  for (const e of entries) idx[e.category].set(e.value, e);
  return idx;
}

/** Libellé d'une valeur ; renvoie la valeur brute si elle n'est pas (ou plus) dans la taxonomie. */
export function labelOf(idx: TaxonomyIndex, category: TaxonomyCategory, value: string | null | undefined): string | null {
  if (!value) return null;
  return idx[category].get(value)?.label ?? value;
}

export function activeOptions(entries: TaxonomyEntry[], category: TaxonomyCategory) {
  return entries
    .filter((e) => e.category === category && e.active)
    .map((e) => ({ value: e.value, label: e.label }));
}
