"use client";

import { Suspense, useEffect, useRef, useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { SignInModal, useOpenSignIn } from "@/features/auth/sign-in-modal";
import { getPublicListingFile, listingFileHref, validListingFileIds, type ListingFileKind, type PublicListingFile } from "@/services/public-listing-files";
import { useSession } from "@/stores/session";
import { toast } from "sonner";

function ListingPdfDownloadButton({ kind, ids, children, disabled, iconOnly = false, ...props }: { kind: "listing-brochure" | "listing-comparison"; ids: string[]; iconOnly?: boolean } & ComponentProps<typeof Button>) {
  const { status } = useSession();
  const openSignIn = useOpenSignIn();
  const [preparing, setPreparing] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  return <Button {...props} type="button" disabled={disabled || preparing && !iconOnly} aria-busy={preparing} onClick={async () => {
    if (status !== "authenticated") { openSignIn(); return; }
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setPreparing(true);
    try {
      const file = await getPublicListingFile(kind, ids, controller.signal);
      if (controller.signal.aborted) return;
      const link = document.createElement("a");
      link.href = file.downloadUrl;
      if (file.fileName) link.download = file.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      if (!controller.signal.aborted) toast.error(error instanceof Error ? error.message : "Failed to download PDF.");
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setPreparing(false);
    }
  }}>{preparing ? iconOnly ? <span className="opacity-40">{children}</span> : "Preparing…" : children}</Button>;
}

/** Auth stays in the website; public file requests themselves carry no credentials. */
export function ListingComparisonPdfButton({ ids, className, kind = "listing-comparison" }: { ids: string[]; className?: string; kind?: "listing-comparison" | "project-comparison" }) {
  const { status } = useSession();
  const openSignIn = useOpenSignIn();
  if (status !== "authenticated") return <Button className={className} onClick={openSignIn}>Compare in PDF</Button>;
  if (!validListingFileIds(kind, ids)) return <Button className={className} onClick={() => toast(kind === "project-comparison" ? "Select two to four projects to compare." : "Select at least two properties to compare.")}>Compare in PDF</Button>;
  if (kind === "listing-comparison") return <ListingPdfDownloadButton kind={kind} ids={ids} className={className}>Compare in PDF</ListingPdfDownloadButton>;
  return <Button asChild className={className}><a href={listingFileHref(kind, ids)} target="_blank" rel="noopener noreferrer">Compare in PDF</a></Button>;
}

export function ListingBrochureLink({ listingId, children, iconOnly, ...props }: { listingId: string; iconOnly?: boolean } & ComponentProps<typeof Button>) {
  return <ListingPdfDownloadButton {...props} kind="listing-brochure" ids={[listingId]} iconOnly={iconOnly}>{children}</ListingPdfDownloadButton>;
}

export function ListingFileViewer({ kind, ids }: { kind: ListingFileKind; ids: string[] }) {
  const { status } = useSession();
  const openSignIn = useOpenSignIn();
  const [file, setFile] = useState<PublicListingFile | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const key = ids.join(",");
  useEffect(() => {
    if (status !== "authenticated") return;
    const controller = new AbortController();
    getPublicListingFile(kind, key.split(","), controller.signal).then(result => {
      if (!controller.signal.aborted) setFile(result);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Something went wrong. Please try again.");
    });
    return () => controller.abort();
  }, [kind, key, status, attempt]);
  const title = kind === "listing-brochure" ? "Listing brochure" : kind === "project-comparison" ? "Project comparison" : "Listing comparison";
  return <main id="main" className="flex h-dvh min-h-0 flex-col bg-white text-[13px] text-black">
    <header className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-rez-smoke px-4">
      <span className="font-semibold">REZIDE · {title}</span>
      {status === "authenticated" && file && <a href={file.downloadUrl} className="rounded-md border border-rez-smoke px-4 py-2 font-semibold hover:bg-rez-cloud">Download PDF</a>}
    </header>
    {status === "loading" ? <p role="status" className="p-6">Loading...</p> : status !== "authenticated" ? <div className="m-auto flex flex-col items-center gap-4"><p>Sign in to view and download this file.</p><Button onClick={openSignIn}>Sign in</Button></div> : error ? <div className="m-auto flex flex-col items-center gap-4 p-6"><p role="alert">{error}</p><Button variant="outline" onClick={() => { setFile(null); setError(""); setAttempt(value => value + 1); }}>Try again</Button></div> : file?.viewUrl ? <iframe src={file.viewUrl} title={file.fileName || title} className="min-h-0 w-full flex-1 border-0" /> : <p role="status" className="m-auto p-6">Preparing…</p>}
    <Suspense fallback={null}><SignInModal /></Suspense>
  </main>;
}
