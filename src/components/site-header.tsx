"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clsx } from "clsx";
import { useCollections } from "@/lib/collections";

const NAV = [
  { href: "/", label: "Explorer", match: (p: string) => p === "/" },
  { href: "/use-cases", label: "Catalogue", match: (p: string) => p.startsWith("/use-cases") },
  { href: "/demos", label: "Démonstrateurs", match: (p: string) => p.startsWith("/demos") },
  { href: "/editions", label: "Veille hebdomadaire", match: (p: string) => p.startsWith("/editions") },
  { href: "/collections", label: "Mes sélections", match: (p: string) => p.startsWith("/collections") },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { collections } = useCollections();
  const total = collections.reduce((n, c) => n + c.items.length, 0);
  if (pathname === "/login") return null;
  return (
    <header data-site-header className="sticky top-0 z-30 border-b border-line bg-paper/92 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-6 px-5 md:px-8">
        <Link href="/" className="flex items-center gap-2.5 font-medium tracking-tight text-ink">
          <span aria-hidden className="grid h-6 w-6 place-items-center rounded-[5px] bg-ink">
            <span className="h-2 w-2 rounded-full bg-lime" />
          </span>
          <span className="text-[15px]">AI Use Case Library</span>
        </Link>
        <nav aria-label="Navigation principale" className="-mx-2 flex flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] md:overflow-visible">
          {NAV.map((n) => {
            const active = n.match(pathname);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "relative shrink-0 rounded-md px-2.5 py-1.5 text-[13.5px] transition-colors",
                  active ? "bg-paper-2 text-ink md:bg-transparent" : "text-muted hover:bg-paper-2 hover:text-ink",
                )}
              >
                {n.label}
                {n.href === "/collections" && total > 0 && (
                  <span className="ml-1.5 rounded-full bg-olive-soft px-1.5 py-px font-mono text-[10.5px] text-olive">
                    {total}
                  </span>
                )}
                {active && <span className="absolute inset-x-2.5 -bottom-[13px] hidden h-[2px] bg-ink md:block" />}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
