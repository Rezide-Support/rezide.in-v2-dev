"use client";

//import { useRouter } from "next/navigation";  
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  directoryFirmHref,
  directoryPersonHref,
  type DirectoryFirm,
  type DirectoryPerson,
} from "./directory-model";
import { LazyDirectoryLeadForm, preloadDirectoryLeadForm } from "./lazy-directory-lead-form";
import { CredentialPills, type CredentialKey } from "./credentials";
import { cn } from "@/lib/utils";

/** Up to two initials from a person's or firm's name: "Deepak Lahori" → "DL", "BDL Estate & Property" → "BE". */
function initialsOf(name: string) {
  const letters = name
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]);
  return letters.join("").toUpperCase() || "?";
}

export function DirectoryPhoto({
  src,
  name,
  portrait = false,
  className,
  eager = false,
  emptyFallback = false,
}: {
  src: string;
  name: string;
  portrait?: boolean;
  className?: string;
  /** Load at once: the photo is the largest thing on screen (Next.js warns when it loads lazily). */
  eager?: boolean;
  emptyFallback?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState("");
  return (
    <div
      className={cn(
        "relative flex min-h-[180px] items-center justify-center bg-rez-cloud p-4",
        portrait ? "sm:w-[150px]" : "sm:w-[180px]",
        className,
      )}
    >
      {src && failedSrc !== src ? (
        <Image
          src={src}
          alt={name}
          fill
          unoptimized
          sizes="180px"
          loading={eager ? "eager" : undefined}
          className={
            portrait ? "object-cover object-top" : "object-contain p-5"
          }
          onError={() => setFailedSrc(src)}
        />
      ) : emptyFallback ? (
        <Image src="/images/empty.gif" alt={`${name}: no photo available`} fill unoptimized sizes="320px" className="object-contain" />
      ) : (
        // No photo: the name's initials on a soft panel that fills the whole slot (small slots shrink the text via [&>span]).
        <span
          role="img"
          aria-label={`${name}: no photo`}
          className="absolute inset-0 grid place-items-center bg-linear-to-br from-[#f4f5f8] to-[#e3e6ed] text-4xl font-semibold tracking-wide text-[#8b909c] select-none"
        >
          {initialsOf(name)}
        </span>
      )}
    </div>
  );
}
export function DirectoryCard({
  firm,
  person,
  eagerFirmLogo = false,
}: {
  firm: DirectoryFirm;
  person?: DirectoryPerson;
  /** On the firm's own page: the badge shares the big logo's file, which loads at once anyway. */
  eagerFirmLogo?: boolean;
}) {
  const [contactOpen, setContactOpen] = useState(false);
  const { rent, sale } = firm;
  const name = person?.name || firm.name;
  const credentials: CredentialKey[] = [
    ...(firm.rera ? ["RERA" as const] : []),
    ...(firm.gst ? ["GST" as const] : []),
  ];
  const profileHref = person
    ? directoryPersonHref(firm, person)
    : directoryFirmHref(firm);
  return (
    <article
      className={cn(
        "grid h-full grid-cols-1 overflow-hidden rounded-[18px] border border-rez-smoke bg-white shadow-[0_2px_6px_0_#2c2c2c1f]",
        // Realtor cards: a portrait column wide enough for the photo to read well.
        person && "sm:max-[1599.98px]:grid-cols-[180px_minmax(0,1fr)] min-[1600px]:grid-cols-[190px_minmax(0,1fr)]",
        !person && "min-h-[305px] sm:grid-cols-[180px_minmax(0,1fr)]",
        // Firm cards on laptops: a narrower logo column and a shorter card.
        !person && "lg:max-[1599.98px]:min-h-[250px] lg:max-[1599.98px]:grid-cols-[150px_minmax(0,1fr)]",
      )}
    >
      <Link
        href={profileHref}
        aria-label={`View ${name}'s profile`}
        className="hidden min-w-0 self-stretch sm:flex"
      >
        <DirectoryPhoto
          src={person ? person.photo : firm.logo}
          name={name}
          portrait={!!person}
          className={cn("min-h-[246px] w-full sm:w-full", !person && "lg:max-[1599.98px]:min-h-[200px]")}
        />
      </Link>
      <div className="flex min-w-0 flex-col gap-5 px-4 py-3.5 sm:gap-4">
        <div className="flex items-center gap-3.5 sm:items-start sm:gap-2.5">
          {person && (
            <Link
              href={profileHref}
              aria-label={`View ${name}'s profile`}
              className="shrink-0 overflow-hidden rounded-[10px] sm:hidden"
            >
              <DirectoryPhoto
                src={person.photo}
                name={name}
                portrait
                className="size-10 min-h-10 p-0 [&>span]:text-xs"
              />
            </Link>
          )}
          <div className="min-w-0 flex-1">
            <h3
              className={cn(
                "text-lg leading-5 font-semibold [overflow-wrap:anywhere]",
                !person && "text-base leading-8 sm:text-xl lg:max-[1599.98px]:text-lg lg:max-[1599.98px]:leading-7",
              )}
            >
              <Link className="hover:no-underline" href={profileHref}>
                {name}
              </Link>
            </h3>
            {person && (
              <Link
                href={directoryFirmHref(firm)}
                className="mt-1 block text-xs leading-[17px] text-rez-graphite hover:no-underline font-secondary"
              >
                {firm.name}
              </Link>
            )}
          </div>
          <Link
            href={directoryFirmHref(firm)}
            aria-label={`View ${firm.name}`}
            className={cn(
              "shrink-0 overflow-hidden rounded-[10px] border border-rez-smoke",
              !person && "sm:hidden",
            )}
          >
            <DirectoryPhoto
              src={firm.logo}
              name={firm.name}
              eager={eagerFirmLogo}
              className="size-10 min-h-10 p-0 text-xs sm:w-10 [&>span]:text-xs [&_img]:p-0"
            />
          </Link>
        </div>
        {!person && (
          <div className="border-b border-rez-smoke pb-3">
            <CredentialPills
              credentials={credentials}
              markSrc="/images/realtors/verification.svg"
            />
          </div>
        )}
        <dl className="grid grid-cols-2 gap-x-1.5 gap-y-3 sm:gap-x-3">
          {person && (
            <DirectoryDetail label="Member of">{person.memberOf?.join(", ") || "NA"}</DirectoryDetail>
          )}
          <DirectoryDetail
            label="Specializing"
            className={!person ? "col-span-2" : undefined}
          >
            <ListPreview items={person ? person.specializations : firm.specializations} href={profileHref} name={name} noun="specializations" />
          </DirectoryDetail>
          {person ? (
            <>
              {/* Only the total; the Rental / Resale split is left out. */}
              <DirectoryDetail label="Firm listings">
                {rent === null && sale === null ? "—" : (rent ?? 0) + (sale ?? 0)}
              </DirectoryDetail>
              <DirectoryDetail label="Speaks">
                <ListPreview items={person.languages} href={profileHref} name={name} noun="languages" oneLine />
              </DirectoryDetail>
            </>
          ) : (
            <>
              <DirectoryDetail label="Location" className="col-span-2">
                <ListPreview items={[...new Set([...firm.subRegions, ...firm.localities])]} href={profileHref} name={name} noun="locations" />
              </DirectoryDetail>
              <DirectoryDetail label="Since">
                {firm.since || "NA"}
              </DirectoryDetail>
              <DirectoryDetail label="Team">
                {firm.people.length}
              </DirectoryDetail>
            </>
          )}
        </dl>
        {person ? (
          <Button
            variant="outline"
            className="mt-auto h-11 w-full gap-3 border-rez-smoke text-sm uppercase sm:h-[48px] sm:max-w-[172px] sm:text-base sm:normal-case"
            onClick={() => setContactOpen(true)}
            onPointerEnter={preloadDirectoryLeadForm}
            onFocus={preloadDirectoryLeadForm}
            onPointerDown={preloadDirectoryLeadForm}
          >
            <Image
              src="/images/realtors/phone-mobile.svg"
              width={18}
              height={18}
              alt=""
              className="sm:hidden"
            />
            <Image
              src="/images/realtors/phone.svg"
              width={20}
              height={20}
              alt=""
              className="hidden sm:block"
            />
            Connect
          </Button>
        ) : (
          <div className="mt-auto flex items-center gap-2 sm:flex-wrap">
            <span className="hidden text-[10px] font-bold tracking-[0.1em] text-rez-graphite sm:inline">
              LIVE LISTINGS
            </span>
            {[
              [rent, "Rental"],
              [sale, "Sale"],
            ].map(([value, label]) => (
              <span
                key={label}
                className="min-w-0 flex-1 rounded-full bg-rez-cloud px-2 py-1 text-center text-[clamp(10px,3vw,12px)] font-semibold sm:flex-none sm:px-3 sm:text-xs"
              >
                <b className="font-extrabold">{value ?? "—"}</b> {label}
                <span className="sm:hidden"> Listings</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <Dialog open={contactOpen} onOpenChange={setContactOpen}>
        <DialogContent className="gap-5 rounded-[20px] p-5 max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-h-[calc(100dvh-16px)] max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-[32px] max-sm:rounded-b-none max-sm:px-4 max-sm:pt-3 max-sm:pb-8 max-sm:[&>button]:top-9 sm:max-w-[583px] sm:px-10 sm:py-6">
          <div
            aria-hidden
            className="mx-auto h-1 w-12 rounded-sm bg-rez-smoke sm:hidden"
          />
          <DialogHeader className="flex-row items-center gap-3 pr-10 text-left">
            <DirectoryPhoto
              src={person?.photo || firm.logo}
              name={name}
              className="hidden size-10 min-h-10 shrink-0 rounded-[10px] p-0 sm:flex sm:w-10 [&>span]:text-sm [&_img]:p-0"
            />
            <div className="min-w-0">
              <DialogTitle className="text-lg font-semibold sm:font-bold">
                Connect with {name}
              </DialogTitle>
              <DialogDescription className="mt-1 text-xs">
                {firm.name}
              </DialogDescription>
            </div>
          </DialogHeader>
          <LazyDirectoryLeadForm firmId={firm.id} recipient={name} embedded />
        </DialogContent>
      </Dialog>
    </article>
  );
}

/** How many items a card's list (specializations, locations) shows before the "+N" button. */
const LIST_PREVIEW = 2;

/**
 * A card's list (a realtor's or firm's specializations, a firm's locations): the first two, then
 * a "+N" button that opens the realtor's or firm's page, where the full list is shown (hovering it
 * lists the rest).
 */
function ListPreview({ items, href, name, noun, oneLine = false }: { items: string[]; href: string; name: string; noun: string; /** Never wraps: long names end in "…" and the "+N" stays visible. */ oneLine?: boolean }) {
  if (items.length === 0) return <>NA</>;
  const rest = items.slice(LIST_PREVIEW);
  return (
    // Wrapping lists flow as text, so the "+N" sits right after the last word rather than on a line of its own.
    <span className={cn(oneLine && "flex min-w-0 flex-nowrap items-center gap-x-1.5 [&>a]:shrink-0")}>
      <span className={cn(oneLine && "min-w-0 truncate")} title={oneLine ? items.slice(0, LIST_PREVIEW).join(", ") : undefined}>{items.slice(0, LIST_PREVIEW).join(", ")}</span>
      {rest.length > 0 && (
        <Link
          href={href}
          title={rest.join(", ")}
          aria-label={`${rest.length} more ${noun}. View ${name}'s profile`}
          className={cn("inline-flex h-5 min-w-7 items-center justify-center rounded-full border border-rez-smoke bg-rez-cloud px-2 text-[11px] leading-none font-bold text-black transition-colors hover:border-black hover:bg-black hover:text-white focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-1 focus-visible:outline-none sm:h-6 sm:text-xs", !oneLine && "ml-1.5 align-middle")}
        >
          +{rest.length}
        </Link>
      )}
    </span>
  );
}

function DirectoryDetail({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 sm:gap-[7px]", className)}>
      <dt className="text-[11px] leading-4 text-rez-graphite font-secondary sm:text-sm">
        {label}
      </dt>
      <dd className="text-[11px] leading-4 font-bold [overflow-wrap:anywhere] sm:text-sm">
        {children}
      </dd>
    </div>
  );
}
