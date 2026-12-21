/** Génère docs/taxonomie.json : codes acceptés par l'ingestion (taxonomie par défaut et énumérations). */
import { writeFileSync } from "node:fs";
import { DEFAULT_TAXONOMY } from "../src/lib/taxonomy";
import {
  CLAIM_NATURES, COMPANY_SIZES, DEMO_STATUSES, EVIDENCE_LEVELS, KPI_TYPES, LEVELS, MATURITIES,
  SOURCE_TYPES, TAXONOMY_CATEGORIES,
} from "../src/lib/schema";

const taxonomy = Object.fromEntries(
  TAXONOMY_CATEGORIES.map((cat) => [
    cat,
    DEFAULT_TAXONOMY.filter((e) => e.category === cat && e.active).map((e) => ({ code: e.value, label: e.label })),
  ]),
);

const out = {
  $comment:
    "Codes à utiliser dans le JSON d'ingestion. Généré par `npm run schema:export` depuis src/lib/taxonomy.ts et src/lib/schema.ts. " +
    "L'onglet Taxonomie du Google Sheets peut ajouter des valeurs : il prime sur cette liste.",
  taxonomy,
  enums: {
    company_size: COMPANY_SIZES,
    maturity: MATURITIES,
    complexity: LEVELS,
    demo_potential: LEVELS,
    commercial_potential: LEVELS,
    evidence_level: EVIDENCE_LEVELS,
    primary_kpi_type: KPI_TYPES,
    primary_kpi_claim: CLAIM_NATURES,
    source_type: SOURCE_TYPES,
    demonstrator_status: DEMO_STATUSES,
    reference_type: ["public"],
  },
};
writeFileSync("docs/taxonomie.json", JSON.stringify(out, null, 2) + "\n");
console.log("docs/taxonomie.json écrit");
