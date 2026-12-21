import { env } from "@/lib/env";

/** Santé minimale, sans donnée : utile pour la supervision. */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok", data_source: env.dataSource, access_mode: env.accessMode });
}
