import type { Metadata } from "next";
import { Suspense } from "react";
import { getPublicCatalog } from "@/lib/data/catalog";
import { toCardDocs } from "@/lib/data/search-docs";
import { buildFacets, SEARCH_SUGGESTIONS } from "@/lib/data/facets";
import { CatalogClient } from "@/components/catalog/catalog-client";

export const metadata: Metadata = { title: "Catalogue" };
export const revalidate = 300;

export default async function CatalogPage() {
  const catalog = await getPublicCatalog();
  return (
    <Suspense>
      <CatalogClient cards={toCardDocs(catalog)} facets={buildFacets(catalog)} suggestions={SEARCH_SUGGESTIONS} />
    </Suspense>
  );
}
