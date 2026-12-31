"use client";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { useSession } from "@/stores/session";
import { useOpenSignIn } from "@/features/auth/sign-in-modal";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Phone, X } from "lucide-react";
import { LeadDialog } from "@/features/properties/detail/lead-dialog";
import type { LeadListing } from "@/features/properties/detail/lead-options";
import { EmptyState, ErrorState } from "@/components/common/feedback";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { propertyHref } from "@/features/properties/property-card";
import Link from "next/link";
import { CoverImage } from "@/components/common/cover-image";
import { DirectoryRequestError, directoryQueries, firmAreaQueries } from "@/services/realtor-directory";
import type { DirectoryPersonDetail } from "./directory-model";
import type { ListingRealtor } from "@/types/models";
import { directoryFirmHref, directoryPersonHref } from "./directory-model";
import { DirectoryPhoto } from "./directory-cards";
import { LazyDirectoryLeadForm, preloadDirectoryLeadForm } from "./lazy-directory-lead-form";
import { AgentCarousel, Breadcrumbs, ProfilePills } from "./profile-parts";
import { realtorQueries } from "@/lib/queries";
import { FirmListings } from "./firm-listings";
import { cn } from "@/lib/utils";

/** What rezide.in's realtor page shows for a field the realtor hasn't filled in. */
const NA = "NA";

const hasAddressText = (value: string) => !!value.trim() && !/^n\/?a$/i.test(value.trim());

function PersonAddressButton({ person }: { person: DirectoryPersonDetail }) {
  const ownAddresses = person.addresses.filter(hasAddressText);
  const useFirmAddress = ownAddresses.length === 0 && !!person.firmName;
  const firm = useQuery({ ...directoryQueries.profile(person.firmName), enabled: useFirmAddress });
  const firmCards = (firm.data?.addressCards ?? []).filter(address =>
    [address.line1, address.line2, address.city, address.pincode].some(hasAddressText),
  );
  if (useFirmAddress && firm.isPending) return <span aria-busy="true">Loading address…</span>;
  if (!ownAddresses.length && !firmCards.length) return <span>{NA}</span>;

  return (
    <Dialog>
      <DialogTrigger className="font-semibold text-[#0066ff] underline-offset-4 hover:underline">
        View<span className="sr-only"> address of {person.name}</span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[750px]">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">Address</DialogTitle>
          <DialogDescription className="text-xs text-rez-graphite">
            {ownAddresses.length ? `${person.name}'s address, as provided.` : person.firmName ? `${person.firmName}'s office address, as provided by the firm.` : "As provided by the realtor."}
          </DialogDescription>
        </DialogHeader>
        {ownAddresses.length ? (
          <div className="flex flex-wrap items-stretch gap-3">
            {ownAddresses.map((address, i) => (
              <address key={`${address}-${i}`} className="min-w-[220px] flex-1 rounded-xl border border-rez-smoke p-6 text-[15px] leading-relaxed whitespace-pre-line text-rez-graphite not-italic shadow-sm">
                {address}
              </address>
            ))}
          </div>
        ) : (
          <div className="flex flex-wrap items-stretch gap-3">
            {firmCards.map((a, i) => (
              <div key={i} className="min-w-[220px] flex-1 rounded-xl border border-rez-smoke p-6 shadow-sm">
                {/* As on the firm page: the first card is the registered address. */}
                <h3 className="mb-4 text-lg font-medium">{a.type || i === 0 ? "Registered Address" : "Office Address"}</h3>
                <address className="text-[15px] leading-relaxed text-rez-graphite not-italic">
                  {a.line1 && <>{a.line1},<br /></>}
                  {a.line2 && <>{a.line2},<br /></>}
                  {[a.city, a.pincode].filter(Boolean).join(" - ")}
                </address>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PersonDetails({ person, popup = false }: { person: DirectoryPersonDetail; popup?: boolean }) {
  const Heading = popup ? "h2" : "h1";
  const socialLinks = [
    { label: "LinkedIn", icon: "linkedin" },
    { label: "Facebook", icon: "facebook" },
    { label: "Instagram", icon: "instagram" },
    { label: "YouTube", icon: "youtube" },
  ].flatMap(social => {
    const url = person.socials.find(link => link.label.toLowerCase() === social.label.toLowerCase())?.url;
    return url && (url.startsWith("https://") || url.startsWith("http://")) ? [{ ...social, url }] : [];
  });
  return <div className={cn("grid min-w-0 gap-6", popup ? "lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-8" : "lg:grid-cols-[minmax(0,1fr)_336px] lg:gap-4")}>
    <div className={cn("flex min-w-0 flex-col gap-6", !popup && "max-sm:contents")}>
      <header className="border-b border-rez-smoke pb-1 max-sm:order-1"><Heading className="text-base font-semibold [overflow-wrap:anywhere]">{person.name}</Heading><p className="mt-1 text-sm text-rez-graphite">{person.firmName || "Firm not provided"}</p></header>
      <section className="max-sm:order-3"><h2 className="mb-2 text-base font-semibold">About me</h2><p className="text-sm leading-normal whitespace-pre-line text-rez-graphite [overflow-wrap:anywhere]">{person.about || NA}</p></section>
      <dl className={cn("grid gap-x-6 gap-y-7 text-sm max-sm:order-4 max-sm:gap-y-5 sm:grid-cols-3 [&_dt]:font-semibold [&_dd]:mt-2 [&_dd]:text-sm [&_dd]:leading-normal [&_dd]:text-rez-graphite", !popup && "lg:text-base")}>
        <div><dt>Working since</dt><dd>{person.since || NA}</dd></div>
        <div><dt>Spoken Language</dt><dd>{person.languages.join(", ") || NA}</dd></div>
        {/* As rezide.in: Address is always a "View" button (the realtor's or, failing that, the firm's address). */}
        <div><dt>Address</dt><dd><PersonAddressButton person={person} /></dd></div>
        {([
          ["Area of Specialization", person.specializations, undefined],
          ["Sub Regions", person.subRegions, "sub-region"],
          ["Localities", person.localities, "locality"],
          ["Projects", person.projects, "project"],
        ] as const).map(([label, values, kind]) => (
          <div key={label} className="sm:col-span-3 [&_dt]:text-base sm:[&_dt]:text-xl">
            <dt>{label}</dt>
            <dd>{values.length ? kind
              ? <BrokerAreaPills brokerId={person.lookupId} kind={kind} names={values} />
              : <ProfilePills names={values} />
              : NA}</dd>
          </div>
        ))}
      </dl>
    </div>
    <aside className={cn("mx-auto flex w-full min-w-0 max-w-[400px] flex-col gap-3 lg:max-w-none", !popup && "max-sm:order-2 max-sm:mb-5")}>
      <DirectoryPhoto src={person.photo} name={person.name} portrait emptyFallback={!popup} className={cn("aspect-[8/7] min-h-0 w-full rounded-[12px] border border-rez-smoke bg-white p-0 sm:w-full [&_img]:object-contain [&_img]:p-1", !popup && "max-sm:aspect-[1.95/1] max-sm:[&_img]:p-0")} />
      {!!socialLinks.length && <nav aria-label="Realtor social links" className={cn("flex flex-wrap justify-center gap-3", !popup && "max-sm:mt-1 max-sm:border-t max-sm:border-rez-smoke max-sm:pt-3")}>
        {socialLinks.map(social => (
          <a key={social.label} href={social.url} target="_blank" rel="noopener noreferrer" aria-label={social.label} className="flex size-9 items-center justify-center rounded-[6px] bg-black text-white shadow-sm">
            <Image src={`/images/social-${social.icon}.svg`} width={18} height={18} alt="" />
          </a>
        ))}
      </nav>}
      {popup && <div className="mt-6"><LazyDirectoryLeadForm firmId={person.firmId} recipient={person.name} stacked /></div>}
    </aside>
  </div>;
}

function PersonFeedback({ lookupId, popup = false }: { lookupId: string; popup?: boolean }) {
  const query = useQuery(directoryQueries.person(lookupId));
  if (!BACKEND_ID_PATTERN.test(lookupId) || query.error instanceof DirectoryRequestError && query.error.status === 404) return <EmptyState icon="user" title="Realtor not found." />;
  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => query.refetch()} />;
  if (!query.data) return <div aria-busy="true" aria-label="Loading realtor profile" className="h-80 animate-pulse rounded-xl bg-rez-cloud" />;
  return <PersonDetails person={query.data} popup={popup} />;
}

function BrokerAreaPills({ brokerId, kind, names }: { brokerId: string; kind: "sub-region" | "locality" | "project"; names: string[] }) {
  const counts = useQuery(firmAreaQueries.counts(brokerId, kind, names, "broker_id"));
  return <ProfilePills names={names} counts={counts.data} loading={counts.isPending} />;
}

export function LivePersonProfile({ lookupId }: { lookupId: string }) {
  const query = useQuery(directoryQueries.person(lookupId));
  const person = query.data;
  // The contact form shows once the realtor has loaded: fetch its code alongside, so it is ready then
  // (it isn't bundled with this module, which listing cards also load for their popup; PERF-25).
  useEffect(preloadDirectoryLeadForm, []);
  return <div className="mx-auto flex w-full max-w-[1344px] flex-col px-4 py-5 sm:py-6 md:px-8">
    <div className="mb-6 [&_a]:text-[#0066ff] [&_nav]:text-sm"><Breadcrumbs items={[{ label: "Find-realtor", href: "/brokers" }, ...(person?.firmName ? [{ label: person.firmName, href: directoryFirmHref({ name: person.firmName }) }] : []), { label: person?.name || "Realtor profile" }]} /></div>
    <PersonFeedback lookupId={lookupId} />
    {person && <div className="mx-auto mt-8 w-full max-w-[1100px]"><LazyDirectoryLeadForm firmId={person.firmId} recipient={person.name} wide /></div>}
    {person && <div className="min-w-0 max-sm:[&_section>div>h2]:text-center max-sm:[&_section>div>h2]:text-base"><FirmListings brokerId={person.id} heading={`${person.name} Listings`} /></div>}
    {person && <OtherAgents personId={person.id} />}
  </div>;
}

/**
 * rezide.in's "OTHER AGENTS": colleagues first, then agents in the same city, up to 8 (from
 * /api/realtors/<id>?only=others). Nothing shows while loading, on failure, or when there are none.
 */
function OtherAgents({ personId }: { personId: string }) {
  // Colleagues only: the full detail also loads the realtor's listings, which this page shows elsewhere (PERF-33).
  const others = useQuery(realtorQueries.colleagues(personId)).data ?? [];
  if (!others.length) return null;
  return <div className="mt-14 min-w-0"><AgentCarousel id="other-agents" heading="Other agents" agents={others} live /></div>;
}

function PersonListingCarousel({ personId, firstName, purpose }: { personId: string; firstName: string; purpose: "sale" | "rent" }) {
  const list = useRef<HTMLUListElement>(null), headingId = useId();
  const query = useQuery(directoryQueries.personListings(personId, purpose, 1));
  const data = query.data;
  const [arrows, setArrows] = useState({ previous: false, next: false });
  useEffect(() => {
    const node = list.current;
    if (!node) return;
    const update = () => setArrows({ previous: node.scrollLeft > 2, next: node.scrollLeft + node.clientWidth < node.scrollWidth - 2 });
    update();
    node.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => { node.removeEventListener("scroll", update); observer.disconnect(); };
  }, [data]);
  const move = (direction: number) => {
    const node = list.current;
    if (!node) return;
    const step = (node.firstElementChild as HTMLElement | null)?.offsetWidth ?? 264;
    const gap = parseFloat(getComputedStyle(node).columnGap) || 0;
    node.scrollBy({ left: direction * (step + gap), behavior: "smooth" });
  };
  return <section className="min-w-0" aria-labelledby={headingId} aria-busy={query.isFetching}>
    <div className="mb-5 flex items-center justify-between gap-3">
      <h3 id={headingId} className="truncate text-xl font-semibold">{firstName || "Realtor"} Listings</h3>
      <div className="flex shrink-0 gap-2">
        <Button variant="outline" aria-label="Previous listings" disabled={!arrows.previous} className="size-8 rounded-full border-rez-smoke bg-white p-0 text-black shadow-sm disabled:opacity-40" onClick={() => move(-1)}><ArrowLeft className="size-4" /></Button>
        <Button variant="outline" aria-label="Next listings" disabled={!arrows.next} className="size-8 rounded-full border-black bg-white p-0 text-black shadow-sm disabled:border-rez-smoke disabled:opacity-40" onClick={() => move(1)}><ArrowRight className="size-4" /></Button>
      </div>
    </div>
    {query.isError ? <ErrorState message={query.error.message} onRetry={() => query.refetch()} /> : !data ? <div className="h-[190px] animate-pulse rounded-xl bg-rez-cloud" /> : !data.items.length ? <EmptyState title={`No ${purpose === "rent" ? "rental" : "sale"} listings available.`} /> : <>
      <ul ref={list} className="flex gap-4 overflow-hidden">{data.items.slice(0, 5).map(property => <li key={property.id} className="w-[calc((100%-16px)/2)] shrink-0"><Link href={propertyHref(property)} className="block min-w-0"><div className="relative h-[150px] overflow-hidden rounded-t-[8px] bg-rez-cloud"><CoverImage src={property.images[0]} alt={property.title} sizes="176px" /></div><h4 className="mt-2 truncate text-xs leading-4 font-semibold text-black">{property.title}</h4><p className="truncate text-xs leading-4 text-rez-graphite">{[property.locality, property.city].filter(Boolean).join(", ")}</p></Link></li>)}</ul>
    </>}
  </section>;
}

/** What a listing already carries about its realtor: enough for the popup without looking them up. */
export type KnownRealtor = { profile: ListingRealtor; firmName: string; firmId?: string };
type PopupPerson = Pick<DirectoryPersonDetail, "id" | "name" | "firstName" | "photo" | "firmName" | "maskedPhone" | "since" | "languages">;

function PopupProfile({ lookupId, purpose, known, listing }: { lookupId: string; purpose: "sale" | "rent"; known?: KnownRealtor; listing?: LeadListing }) {
  const query = useQuery({ ...directoryQueries.person(lookupId), enabled: !known && BACKEND_ID_PATTERN.test(lookupId) });
  const person: PopupPerson | undefined = known
    ? { id: lookupId, ...known.profile, firmName: known.firmName }
    : query.data;
  if (!person) return <PersonFeedback lookupId={lookupId} popup />;
  return <div className="flex min-w-0 flex-col">
    <div data-realtor-profile-card className="flex w-full max-w-[350px] items-center gap-4 rounded-[12px] border border-rez-smoke bg-white p-3 shadow-md [@media(max-width:430px)]:max-w-none">
      <DirectoryPhoto src={person.photo} name={person.name} portrait className="size-24 min-h-0 shrink-0 overflow-hidden rounded-full bg-white p-0 sm:w-24 [&_img]:object-cover" />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-base font-semibold text-[#609fff]"><Link href={directoryPersonHref({ name: person.firmName }, person)} className="no-underline hover:no-underline">{person.name}</Link></h2>
        <p className="mt-1 truncate text-sm text-black">{person.firmName ? <Link href={directoryFirmHref({ name: person.firmName })} className="no-underline hover:no-underline">{person.firmName}</Link> : "Firm not provided"}</p>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-rez-smoke pt-2">
          <span className="truncate text-sm text-rez-graphite">{person.maskedPhone || "Phone not provided"}</span>
          <LeadDialog mode="contact" title="Contact the realtor" description={listing?.name || `Contact ${person.name}`} target={{ propertyId: listing?.id, realtorId: listing?.brokerId || person.id }} recipient={person.name} listing={listing} defaultIntent="Please contact me" mobileSheet>
            <Button size="icon" aria-label={`Contact ${person.name}`} disabled={!!listing && (!listing.firmId || !listing.brokerId)} className="size-9 shrink-0 rounded-[6px] bg-black text-white shadow-sm hover:bg-black/85"><Phone className="size-4" fill="currentColor" /></Button>
          </LeadDialog>
        </div>
      </div>
    </div>
    <section className="mt-7"><h3 className="text-base font-semibold text-black">Working since</h3><p className="mt-3 text-sm text-rez-graphite">{person.since || NA}</p></section>
    <section className="mt-7"><h3 className="text-base font-semibold text-black">Spoken Languages</h3><p className="mt-3 text-sm text-rez-graphite">{person.languages.join(", ") || NA}</p></section>
    <div className="mt-6 border-t border-rez-smoke pt-4"><PersonListingCarousel key={`${person.id}:${purpose}`} personId={person.id} firstName={person.firstName} purpose={purpose} /></div>
  </div>;
}

/**
 * Queries mount only after opening; listing mode is passed from the card, not inferred from a URL.
 * With `known` (the listing came with its realtor) the realtor isn't looked up at all.
 */
export function RealtorProfilePopup({ lookupId, purpose, label, known, listing, requireSignIn = false }: { lookupId: string; purpose: "sale" | "rent"; label: string; known?: KnownRealtor; listing?: LeadListing; requireSignIn?: boolean }) {
  const [open, setOpen] = useState(false);
  const { session } = useSession();
  const openSignIn = useOpenSignIn();
  if (!BACKEND_ID_PATTERN.test(lookupId)) return <span>{label || "Not provided"}</span>;
  return <Dialog open={open && (!requireSignIn || !!session)} onOpenChange={next => {
    if (next && requireSignIn && !session) { openSignIn(); return; }
    setOpen(next);
  }}>
    <DialogTrigger asChild><button type="button" className="text-left font-semibold no-underline hover:no-underline" aria-label={`View realtor profile: ${label}`}>{label}</button></DialogTrigger>
    <DialogContent
      showCloseButton={false}
      overlayClassName="bg-black/80 supports-backdrop-filter:backdrop-blur-none"
      className="flex h-[600px] max-h-dvh w-full max-w-lg flex-col gap-0 overflow-hidden rounded-none border border-rez-smoke bg-[#F3F0F0] p-6 sm:max-w-[400px] sm:rounded-[8px] md:h-auto [@media(max-width:430px)]:inset-x-0 [@media(max-width:430px)]:top-auto [@media(max-width:430px)]:bottom-0 [@media(max-width:430px)]:translate-none [@media(max-width:430px)]:rounded-t-[10px] [@media(max-width:430px)]:border-0 [@media(max-width:430px)]:p-0"
    >
      <DialogClose className="absolute top-[15px] right-[15px] z-10 flex size-4 items-center justify-center rounded-sm text-rez-graphite hover:text-black after:absolute after:-inset-2 [@media(max-width:430px)]:top-4 [@media(max-width:430px)]:right-4" aria-label="Close"><X className="size-4" aria-hidden /></DialogClose>
      <DialogHeader className="sr-only"><DialogTitle>Realtor profile</DialogTitle><DialogDescription>Realtor information and {purpose === "rent" ? "rental" : "sale"} listings.</DialogDescription></DialogHeader>
      <div aria-hidden className="mx-auto mt-4 hidden h-2 w-[100px] shrink-0 rounded-full bg-[#e4e4e7] [@media(max-width:430px)]:block" />
      <div data-realtor-profile-scroll className="h-[600px] min-h-0 overflow-y-auto pt-4 scrollbar-none [@media(max-width:430px)]:p-4">
        {open && (!requireSignIn || !!session) && <PopupProfile lookupId={lookupId} purpose={purpose} known={known} listing={listing} />}
      </div>
    </DialogContent>
  </Dialog>;
}
