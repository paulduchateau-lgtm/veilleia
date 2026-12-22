/** Spécification partagée du classeur : onglets, listes déroulantes, instructions. */
import {
  CLAIM_NATURES, COMPANY_SIZES, DEMO_STATUSES, EDITION_STATUSES, EVIDENCE_LEVELS, KPI_TYPES, LEVELS, MATURITIES,
  REFERENCE_TYPES, SOURCE_TYPES, TAXONOMY_CATEGORIES, USE_CASE_STATUSES,
} from "../../src/lib/schema";
import { DEFAULT_TAXONOMY } from "../../src/lib/taxonomy";
import {
  DEMO_COLUMNS, EDITION_COLUMNS, EMBEDDING_COLUMNS, SOURCE_COLUMNS, TABS, TAXONOMY_COLUMNS, USE_CASE_COLUMNS,
} from "../../src/lib/sheets/columns";

const tax = (cat: string) => DEFAULT_TAXONOMY.filter((e) => e.category === cat).map((e) => e.value);

export interface TabSpec {
  name: string;
  columns: readonly string[];
  /** Listes déroulantes : colonne → valeurs admises. */
  lists: Record<string, readonly string[]>;
  /** Colonnes à saisir en texte brut (dates ISO conservées telles quelles). */
  textColumns: string[];
  widths?: Record<string, number>;
  hidden?: boolean;
}

export const TAB_SPECS: TabSpec[] = [
  {
    name: TABS.useCases,
    columns: USE_CASE_COLUMNS,
    lists: {
      status: USE_CASE_STATUSES, company_size: COMPANY_SIZES, maturity: MATURITIES, complexity: LEVELS,
      evidence_level: EVIDENCE_LEVELS, demo_potential: LEVELS, commercial_potential: LEVELS, reference_type: REFERENCE_TYPES,
      primary_kpi_type: KPI_TYPES, primary_kpi_claim: CLAIM_NATURES, industry: tax("industry"),
      business_function: tax("business_function"), business_process: tax("business_process"),
    },
    textColumns: ["id", "deployment_date", "published_at", "updated_at", "last_verified_at", "primary_kpi_value", "employee_count"],
    widths: { title: 320, short_description: 360, business_problem: 360, solution: 360 },
  },
  {
    name: TABS.sources, columns: SOURCE_COLUMNS,
    lists: { source_type: SOURCE_TYPES, evidence_level: EVIDENCE_LEVELS },
    textColumns: ["publication_date", "verification_date"], widths: { source_title: 300, source_url: 320 },
  },
  {
    name: TABS.demos, columns: DEMO_COLUMNS, lists: { status: DEMO_STATUSES }, textColumns: [], widths: { title: 300 },
  },
  {
    name: TABS.taxonomy, columns: TAXONOMY_COLUMNS, lists: { category: TAXONOMY_CATEGORIES, active: ["TRUE", "FALSE"] }, textColumns: [],
  },
  {
    name: TABS.editions, columns: EDITION_COLUMNS, lists: { status: EDITION_STATUSES },
    textColumns: ["edition_date", "research_period_start", "research_period_end"], widths: { executive_summary: 360 },
  },
  { name: TABS.embeddings, columns: EMBEDDING_COLUMNS, lists: {}, textColumns: [], hidden: true },
];

export const INSTRUCTIONS: string[][] = [
  ["AI Use Case Library — mode d'emploi du classeur"],
  [""],
  ["Ce classeur est la source de vérité éditoriale. Le site le lit côté serveur ; il ne doit jamais être partagé publiquement."],
  ["Périmètre : uniquement des connaissances publiques ou des données synthétiques. Aucune donnée client, aucune référence interne."],
  [""],
  ["Cycle de vie d'une fiche (colonne status de Use_cases)"],
  ["draft : en préparation, invisible sur le site."],
  ["to_review : à vérifier, invisible. La veille y place les fiches de niveau de preuve D."],
  ["published : visible (sauf niveau de preuve D, toujours masqué). La veille publie directement ses nouvelles fiches."],
  ["archived : retirée du catalogue, conservée pour l'historique."],
  [""],
  ["Règles de saisie"],
  ["- Ne jamais modifier la colonne id d'une fiche existante (elle sert aux liens, aux sources et à l'idempotence de la veille)."],
  ["- slug : minuscules, chiffres et tirets ; il forme l'URL permanente /use-cases/<slug>."],
  ["- Dates au format AAAA-MM-JJ (ou AAAA-MM pour deployment_date)."],
  ["- Listes courtes (tags, ai_technologies, vendors, related_use_cases) : valeurs séparées par « ; »."],
  ["- Listes de phrases (risks, success_factors, documented_benefits, qualification_questions, consulting_opportunities) : une par ligne (Alt+Entrée)."],
  ["- Laisser vide une information non documentée. Ne jamais compléter par supposition."],
  ["- primary_kpi_type = volume_processed pour un volume traité : ce n'est pas un gain. time_saving n'est pas cost_saving."],
  ["- primary_kpi_claim : documented (source A), declared (B/C), estimated (extrapolation)."],
  ["- reference_type : public (référence publique vérifiée) ou synthetic (démonstration)."],
  ["- Chaque fiche publiée doit avoir au moins une ligne dans Sources, avec une URL publique."],
  [""],
  ["Niveaux de preuve (evidence_level)"],
  ["A : source indépendante ou publication primaire détaillée avec méthodologie."],
  ["B : témoignage client nominatif ou étude de cas éditeur chiffrée, sans audit indépendant."],
  ["C : déploiement rapporté, résultats peu détaillés ou qualitatifs."],
  ["D : non vérifié. Jamais affiché."],
  [""],
  ["Après modification : la synchronisation planifiée met le site à jour (quotidienne), ou déclencher /api/sync."],
  ["L'onglet _embeddings est technique (index sémantique) : ne pas le modifier à la main."],
  ["L'onglet Taxonomie permet d'ajouter ou renommer des valeurs sans toucher au code (category, value en snake_case, label)."],
];
