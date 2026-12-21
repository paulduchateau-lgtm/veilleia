import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-5 py-24 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-2 text-[26px] font-semibold tracking-tight">Page introuvable</h1>
      <p className="mt-3 text-[14.5px] text-muted">
        Cette fiche n&apos;existe pas, n&apos;est pas encore publiée ou a été archivée.
      </p>
      <Link href="/use-cases" className="btn mt-6">Retour au catalogue</Link>
    </div>
  );
}
