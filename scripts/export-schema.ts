/** Génère docs/ingestion.schema.json (JSON Schema) à partir du schéma Zod d'ingestion. */
import { writeFileSync } from "node:fs";
import { z } from "zod";
import { ingestPayloadSchema } from "../src/lib/ingest/schema";

const schema = z.toJSONSchema(ingestPayloadSchema, { io: "input", unrepresentable: "any" });
writeFileSync("docs/ingestion.schema.json", JSON.stringify({ $id: "ai-use-case-library/ingest/1.0", title: "AI Use Case Library — ingestion", ...schema }, null, 2) + "\n");
console.log("docs/ingestion.schema.json écrit");
