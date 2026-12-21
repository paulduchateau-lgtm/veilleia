import type { Metadata } from "next";
import { getPublicCatalog } from "@/lib/data/catalog";
import { toCardDocs } from "@/lib/data/search-docs";
import { presalesSummary } from "@/lib/presales";
import { env } from "@/lib/env";
import { labelOf } from "@/lib/taxonomy";
import { CollectionsClient } from "@/components/collections-client";

export const metadata: Metadata = { title: "Mes sélections" };
export const revalidate = 300;

export default async function CollectionsPage() {
  const c = await getPublicCatalog();
  const label = (cat: "industry" | "business_function" | "business_process", v: string | null) => labelOf(c.tax, cat, v);
  const summaries = Object.fromEntries(
    c.useCases.map((u) => [u.id, presalesSummary(u, c.sources.filter((s) => s.use_case_id === u.id), { siteUrl: env.siteUrl, label })]),
  );
  return <CollectionsClient cards={toCardDocs(c)} summaries={summaries} />;
}
