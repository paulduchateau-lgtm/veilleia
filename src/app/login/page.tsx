import type { Metadata } from "next";

export const metadata: Metadata = { title: "Connexion" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const error = sp.error === "1" || sp.error === "rate";
  const message = sp.error === "rate" ? "Trop de tentatives. Réessayez dans une minute." : "Mot de passe incorrect.";
  const next = typeof sp.next === "string" && /^\/[a-z0-9/_-]*$/i.test(sp.next) ? sp.next : "/";
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-sm flex-col justify-center px-5">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="grid h-7 w-7 place-items-center rounded-[6px] bg-ink">
          <span className="h-2.5 w-2.5 rounded-full bg-lime" />
        </span>
        <span className="text-[16px] font-medium">AI Use Case Library</span>
      </div>
      <h1 className="mt-8 text-[24px] font-semibold tracking-tight">Accès réservé</h1>
      <p className="mt-2 text-[14px] text-muted">Prototype à usage professionnel. Saisissez le mot de passe communiqué par l&apos;administrateur.</p>
      <form method="post" action="/api/auth/login" className="mt-6 space-y-3">
        <input type="hidden" name="next" value={next} />
        <label htmlFor="password" className="block text-[13px] font-medium">Mot de passe</label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          autoFocus
          aria-invalid={error}
          aria-describedby={error ? "err" : undefined}
          className="h-10 w-full rounded-md border border-line-strong bg-surface px-3 text-[15px]"
        />
        {error && (
          <p id="err" role="alert" className="text-[13px] text-danger">
            {message}
          </p>
        )}
        <button type="submit" className="btn btn-primary h-10 w-full justify-center">
          Se connecter
        </button>
      </form>
    </div>
  );
}
