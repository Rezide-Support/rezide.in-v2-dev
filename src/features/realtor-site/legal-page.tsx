import Link from "next/link";
import { connection } from "next/server";
import { Download, ExternalLink } from "lucide-react";
import { Suspense } from "react";
import { cn } from "@/lib/utils";
import { getLegalVersions, type LegalType } from "./legal.server";
import { REALTOR_PATHS } from "./paths";

const DOCUMENTS: { type: LegalType; title: string; href: string }[] = [
  { type: "terms", title: "Terms & Conditions", href: REALTOR_PATHS.terms },
  { type: "privacy", title: "Privacy Policy", href: REALTOR_PATHS.privacy },
];
const BUTTON = "inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm font-semibold";

/** "15 Dec 2026", in India time. */
const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
};

async function Versions({ type, title }: { type: LegalType; title: string }) {
  await connection();
  const versions = await getLegalVersions(type).catch(() => null);
  if (!versions) return <p className="mt-6 text-sm text-destructive">We couldn’t load the {title} right now. Please try again in a moment.</p>;
  const [current, ...earlier] = versions;
  if (!current) return <p className="mt-6 text-sm text-[#6b6f7b]">The {title} will be published here soon.</p>;
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#6b6f7b]">{current.label} · in effect since {formatDate(current.effectiveAt)}</p>
        <div className="flex gap-2">
          <a href={current.viewUrl} target="_blank" rel="noreferrer" className={cn(BUTTON, "border-[#d3d6e0] hover:border-black")}><ExternalLink className="size-4" aria-hidden /> Open</a>
          <a href={current.downloadUrl} className={cn(BUTTON, "border-black bg-black text-white hover:bg-black/85")}><Download className="size-4" aria-hidden /> Download PDF</a>
        </div>
      </div>
      {current.summary && (
        <section className="mt-6 rounded-[8px] border border-[#e3e6ee] bg-[#f8f9fc] p-4">
          <h2 className="text-sm font-semibold">What’s in this version</h2>
          <p className="mt-1 text-sm whitespace-pre-line text-[#3d414c]">{current.summary}</p>
        </section>
      )}
      <iframe title={`${title} ${current.label}`} src={current.viewUrl} className="mt-6 h-[75vh] w-full rounded-[8px] border border-[#e3e6ee] bg-white" />
      {earlier.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-semibold">Earlier versions</h2>
          <ul className="mt-3 divide-y divide-[#e3e6ee] rounded-[8px] border border-[#e3e6ee]">
            {earlier.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>{v.label} <span className="text-[#6b6f7b]">· effective {formatDate(v.effectiveAt)}</span></span>
                <a href={v.downloadUrl} className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"><Download className="size-4" aria-hidden /> Download</a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export function LegalPage({ type }: { type: LegalType }) {
  const { title } = DOCUMENTS.find((d) => d.type === type)!;
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 text-[#111318] sm:px-6">
      <nav aria-label="Legal documents" className="mb-6 flex gap-4 text-sm">
        {DOCUMENTS.map((d) => (
          <Link key={d.type} href={d.href} aria-current={d.type === type ? "page" : undefined} className={d.type === type ? "font-semibold underline underline-offset-4" : "text-[#6b6f7b] hover:text-black"}>{d.title}</Link>
        ))}
      </nav>
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <Suspense fallback={<p className="mt-6 text-sm text-[#6b6f7b]">Loading…</p>}><Versions type={type} title={title} /></Suspense>
    </div>
  );
}
