import { NextResponse, type NextRequest } from "next/server";
import { env } from "./lib/env";
import { SESSION_COOKIE, verifySessionValue } from "./lib/auth/session";

/**
 * Contrôle d'accès à la consultation (mode « password »).
 * Les endpoints machine (/api/ingest, /api/sync, /api/pipeline) ont leur propre secret Bearer et sont exclus ici.
 */
const PUBLIC_PATHS = ["/login", "/api/auth/login", "/api/auth/logout", "/api/ingest", "/api/sync", "/api/pipeline", "/api/health"];

export function proxy(req: NextRequest) {
  if (env.accessMode === "open") return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();

  if (!env.sessionSecret) {
    return new NextResponse("Accès protégé : SITE_PASSWORD n'est pas configuré sur le serveur.", { status: 503 });
  }
  if (verifySessionValue(req.cookies.get(SESSION_COOKIE)?.value, env.sessionSecret)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  // Seul le chemin est conservé (jamais de paramètres de recherche).
  url.search = pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|ort/|favicon.ico|robots.txt).*)"],
};
