import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { createSessionValue, safeEqual, SESSION_COOKIE, SESSION_TTL_SECONDS } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`login:${ip}`, 10, 60_000)) {
    const url = new URL("/login", req.url);
    url.searchParams.set("error", "rate");
    return NextResponse.redirect(url, 303);
  }
  const form = await req.formData().catch(() => null);
  const password = String(form?.get("password") ?? "");
  const nextRaw = String(form?.get("next") ?? "/");
  const next = /^\/[a-z0-9/_-]*$/i.test(nextRaw) ? nextRaw : "/";

  if (!env.sitePassword || !safeEqual(password, env.sitePassword)) {
    const url = new URL("/login", req.url);
    url.searchParams.set("error", "1");
    if (next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url, 303);
  }
  const res = NextResponse.redirect(new URL(next, req.url), 303);
  res.cookies.set(SESSION_COOKIE, createSessionValue(env.sessionSecret), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return res;
}
