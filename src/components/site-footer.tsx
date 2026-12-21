import Link from "next/link";
import { getCatalog } from "@/lib/data/catalog";

export async function SiteFooter() {
  let synced: string | null = null;
  let source = "";
  try {
    const c = await getCatalog();
    synced = c.meta.syncedAt;
    source = c.meta.source === "google_sheets" ? "Google Sheets" : "Jeu de démonstration synthétique";
  } catch {
    /* le pied de page ne doit jamais faire échouer une page */
  }
  return (
    <footer data-site-footer className="mt-24 border-t border-line">
      <div className="mx-auto grid max-w-[1240px] gap-6 px-5 py-8 text-[12.5px] text-muted md:grid-cols-[1.4fr_1fr] md:px-8">
        <div className="space-y-2">
          <p>
            Prototype indépendant à usage professionnel. Contenus issus de sources publiques ou de données
            synthétiques, sans approbation d&apos;un cabinet ou d&apos;un éditeur.
          </p>
          <p className="text-ink-2">
            Ne saisissez aucune donnée client confidentielle. Vos recherches restent dans votre navigateur.
          </p>
        </div>
        <div className="space-y-1 md:text-right">
          <p>
            <Link href="/methodologie" className="underline decoration-line-strong hover:text-ink">
              Méthodologie, niveaux de preuve et flux de données
            </Link>
          </p>
          {synced && (
            <p className="font-mono text-[11px]">
              {source} · synchronisé le{" "}
              {new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Paris" }).format(
                new Date(synced),
              )}
            </p>
          )}
        </div>
      </div>
    </footer>
  );
}
