import { getPublicCatalog } from "@/lib/data/catalog";
import { renderNewsletter } from "@/lib/newsletter";
import { env } from "@/lib/env";

/** GET /api/newsletter/:id — HTML autonome de l'édition (à coller dans l'outil d'envoi). */
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: RouteContext<"/api/newsletter/[id]">) {
  const { id } = await ctx.params;
  const c = await getPublicCatalog();
  const edition = c.editions.find((e) => e.id === id);
  if (!edition) return new Response("Édition introuvable", { status: 404 });
  const html = renderNewsletter({ edition, useCases: c.useCases, demos: c.demos, siteUrl: env.siteUrl });
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "content-disposition": `inline; filename="newsletter-${edition.id}.html"`,
      // Le HTML de l'e-mail ne contient aucun script : CSP maximale à l'affichage.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
