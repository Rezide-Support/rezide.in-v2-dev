import { guardSearch } from "./search-guard";
import { publicFirm, image, membershipNames, publicSocials, publicAddresses, publicAddressCards } from "@/features/realtors/public-mapper";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import "server-only";
import { publicCache } from "@/lib/api/cache-headers";
import { guardLead, checkLeadBot } from "./lead-guard";
import { ProxyError, upstream } from "./rezide-upstream";
import { z } from "zod";
import { count, record, text, type DirectoryFirm } from "@/features/realtors/directory-model";
import { directoryOptions } from "@/features/realtors/directory-filtering";
import { sharedCache } from "@/lib/shared-cache";
import { toProperty, type BackendListing } from "@/services/property-mapper";
import { toBackendCity } from "@/services/locations";
import { personalNameText } from "@/lib/validation";
import { realtorContactInput } from "@/features/realtors/contact-input";
import { connection } from "next/server";


const stringList = z.array(z.string().trim().min(1).max(200)).max(100).optional();
const filtersSchema = z.object({ subRegions: stringList, locality: stringList, projects: stringList, searchParams: stringList, specialization: stringList });
const phone = z.string().transform(v => v.replace(/\s/g, "")).pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number."));
const name = z.string().trim().min(2).max(100);
const email = z.email().max(254);

export const invitationInput = z.object({ type: z.literal("listRealtors"), fullName: personalNameText.min(2).max(100), email, mobile: phone, realtorName: name, source: z.literal("Rezide.in find realtor page") });

function positive(value: string | null, fallback: number, max: number) {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, max) : fallback;
}
async function json(request: Request) {
  try { return await request.json(); } catch { throw new ProxyError("Send a valid JSON body.", 400); }
}
const citySchema = z.string().trim().max(100);
/** One page of the directory's firms in `city` ("" for every city), mapped to their public fields. */
async function directoryPage(filters: Record<string, unknown>, city: string, page: number, pageSize: number) {
  // The city's firms: their office is there, or they have live listings there (`cityMatch=listings`;
  // most firms have no office city on record, so the office alone hid nearly all of them).
  const upstreamParams = new URLSearchParams({ page: String(page), pageSize: String(pageSize), ...(city ? { city: toBackendCity(city), cityMatch: "listings" } : {}) });
  // realtorDirectory: the backend returns (and counts) only subscribed firms, without the firms hidden from listings.
  const raw = record(await upstream(`/brokers/filter/web?${upstreamParams}`, { status: "complete", active_status: "active", sortBy: [1], ...filters, realtorDirectory: true }, 60));
  const total = count(raw.broker_count);
  if (!Array.isArray(raw.data) || total === null || !Number.isInteger(total)) throw new ProxyError("The directory response is missing firms or its total.", 502);
  return { data: raw.data.map(publicFirm), broker_count: total, raw };
}
export async function directoryRoute(request: Request) {
  return handle(async () => {
    const params = new URL(request.url).searchParams;
    const parsed = filtersSchema.parse(await json(request));
    const filters = Object.fromEntries(Object.entries(parsed).filter(([, values]) => values?.length));
    const page = positive(params.get("page"), 1, 10000), pageSize = positive(params.get("pageSize"), 6, 100);
    const city = citySchema.parse(params.get("city") || "");
    const { data, broker_count, raw } = await directoryPage(filters, city, page, pageSize);
    return { data, broker_count, page, pageSize,
      ...Object.fromEntries(["pageCount", "totalPages", "total_pages"].filter(k => count(raw[k]) !== null).map(k => [k, count(raw[k])])) };
  });
}

/** Every firm the directory lists in `city`, page by page, as the finder's people search reads them. */
async function allDirectoryFirms(city: string): Promise<DirectoryFirm[]> {
  const first = await directoryPage({}, city, 1, 100);
  const firms = [...first.data];
  const seen = new Set(firms.map(f => f.id));
  // Advance using the actual number served, even if upstream clamps below 100.
  let page = 1, received = first.data.length;
  while (received < first.broker_count) {
    if (!first.data.length || page >= 10000) throw new ProxyError("The directory could not load all firms.", 502);
    const next = await directoryPage({}, city, ++page, 100);
    let added = 0;
    for (const firm of next.data) if (!seen.has(firm.id)) { seen.add(firm.id); firms.push(firm); added++; }
    if (!next.data.length || !added) throw new ProxyError("The directory returned an incomplete set of firms.", 502);
    received += next.data.length;
  } 
  return firms;
}

/** How long a city's filter options are reused (performance audit PERF-06). */
const DIRECTORY_OPTIONS_TTL_MS = 10 * 60_000;
/** Cities whose options are kept; bounded, as `city` comes from the query string. */
const directoryOptionsCache = sharedCache("realtorDirectoryOptions.v1", 50);
/**
 * GET /api/brokers/options?city=: the realtor finder's filter options (specializations, locations,
 * languages, genders) for a city. They are built from every firm the directory lists there, so the
 * server reads those pages once per city and keeps the short lists, instead of every visitor's browser
 * downloading every firm one page after another (performance audit PERF-06).
 */
export async function directoryOptionsRoute(request: Request) {
  // Per request, as the other GET routes here: without it the build tries to prerender this route
  // and its interruption would be caught and logged as a failure below.
  await connection();
  return handle(async () => {
    guardSearch(request, Date.now(), "broker-options");
    const city = citySchema.parse(new URL(request.url).searchParams.get("city") || "");
    return directoryOptionsCache.get(city, DIRECTORY_OPTIONS_TTL_MS, async () => directoryOptions(await allDirectoryFirms(city)));
  }, 60);
}
/** Forgets every city's filter options (tests). */
export const resetDirectoryOptions = () => directoryOptionsCache.clear();
export async function searchRoute(request: Request) {
  return handle(async () => {
    guardSearch(request);
    const p = new URL(request.url).searchParams, q = (p.get("q") || "").trim();
    if (!q) return { result: [] };
    if (q.length > 200 || (p.get("scope") && p.get("scope") !== "broker")) throw new ProxyError("Invalid realtor search.", 400);
    const city = z.string().trim().max(100).parse(p.get("city") || "");
    // realtorDirectory: suggest only firms and people the realtors page lists.
    const raw = record(await upstream(`/repository/locality/search/list/${encodeURIComponent(q)}/broker?realtorDirectory=true${city ? `&city=${encodeURIComponent(city)}` : ""}`, undefined, 0));
    if (!Array.isArray(raw.result)) throw new ProxyError("The search service returned invalid suggestions.", 502);
    return { result: raw.result.map(value => { const s = record(value); return { source: text(s.source), name: text(s.name), id: text(s._id), firmName: text(s.firm_name) }; }).filter(s => s.name) };
  });
}
export async function countsRoute(request: Request) {
  return handle(async () => {
    const id = new URL(request.url).searchParams.get("firm_id")?.trim();
    if (!id || id.length > 200) throw new ProxyError("A firm ID is required.", 400);
    const raw = record(await upstream(`/inventory/Listing/mobile/all?firm_id=${encodeURIComponent(id)}`, {}, 60));
    return { rent: count(raw.result_rent), sale: count(raw.result_sale) };
  });
}
/** Firm-name lookup shared by the current and legacy public profile URLs. */
export async function firmProfileRoute(request: Request) {
  await connection();
  const params = new URL(request.url).searchParams;
  return handle(async () => {
    const firmName = z.string().trim().min(1).max(200).parse(params.get("name"));
    const raw = record(await upstream(`/brokers/filter/web?searchParams=${encodeURIComponent(firmName)}&page=1&pageSize=1`, { searchParams: firmName }, 60));
    if (!Array.isArray(raw.data)) throw new ProxyError("The firm service returned an invalid response.", 502);
    if (!raw.data.length) throw new ProxyError("Firm not found.", 404);
    const source = record(raw.data[0]), info = record(source.general_information);
    const socials = publicSocials(info);
    return { ...publicFirm(source), about: text(info.about_us), entityType: text(record(info.firm_type).name),
      addresses: publicAddresses(source.addresses), addressCards: publicAddressCards(source.addresses), socials };
  }, 60);
}

/** Map listings on the server; raw prices and private backend fields never leave here. */
export async function firmListingsRoute(request: Request) {
  await connection();
  const params = new URL(request.url).searchParams;
  return handle(async () => {
    const firmId = params.get("firm_id"), brokerId = params.get("broker_id");
    if (!!firmId === !!brokerId) throw new ProxyError("Provide either a firm ID or a realtor ID.", 422);
    const targetId = z.string().trim().min(1).max(200).parse(brokerId || firmId);
    const purpose = z.enum(["sale", "rent"]).parse(params.get("purpose") || "sale");
    const page = positive(params.get("page"), 1, 10000), pageSize = 9;
    // Always the Rezide backend, for a realtor as for a firm, even when the frontend service serves the other listings.
    const raw = record(await upstream(`/inventory/Listing/mobile/all?${brokerId ? "broker_id" : "firm_id"}=${encodeURIComponent(targetId)}`, { page, pageSize, property_purpose: purpose }, 60));
    if (!Array.isArray(raw.data)) throw new ProxyError("The listing service returned an invalid response.", 502);
    const sale = count(raw.result_sale), rent = count(raw.result_rent);
    if (sale === null || rent === null) throw new ProxyError("The listing service did not return listing totals.", 502);
    const total = purpose === "sale" ? sale : rent;
    return { items: raw.data.filter(value => text(record(record(value).commercial_details).property_purpose) === purpose).map(value => toProperty(record(value) as BackendListing)), sale, rent, total, page, perPage: pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
  }, 60);
}
/* ---------------- Realtor person cache (incident review FE-8) ---------------- */

/** How long a realtor's public profile is reused for every visitor. */
const PERSON_TTL_MS = 10 * 60_000;
/** An unknown realtor id is remembered this long. */
const PERSON_NOT_FOUND_TTL_MS = 60_000;
/** Realtors kept; the least recently used is dropped first. Each entry is a small public profile. */
const PERSON_MAX_ENTRIES = 2000;

type PersonProfile = Awaited<ReturnType<typeof loadPerson>>;
type PersonEntry = { value: Promise<PersonProfile>; doneAt?: number; ttl: number };
/** On globalThis so every route bundle in the process shares one cache. */
const PERSON_KEY = Symbol.for("rezide.realtorPerson.v1");
const personStore = globalThis as typeof globalThis & { [PERSON_KEY]?: Map<string, PersonEntry> };
const personCache = (personStore[PERSON_KEY] ??= new Map<string, PersonEntry>());

/**
 * A realtor's public profile, shared by every visitor for PERSON_TTL_MS. Every property card
 * asks for its realtor, and the backend lookup scans all brokers, so repeat lookups used to hit
 * the backend each time. Lookups that arrive together share one call. Failures aren't kept,
 * except "not found", kept for a minute.
 */
function cachedPerson(lookupId: string, now = Date.now()): Promise<PersonProfile> {
  const hit = personCache.get(lookupId);
  if (hit && (hit.doneAt === undefined || now - hit.doneAt < hit.ttl)) {
    personCache.delete(lookupId);
    personCache.set(lookupId, hit);
    return hit.value;
  }
  const value = loadPerson(lookupId);
  const entry: PersonEntry = { value, ttl: PERSON_TTL_MS };
  personCache.delete(lookupId);
  personCache.set(lookupId, entry);
  while (personCache.size > PERSON_MAX_ENTRIES) personCache.delete(personCache.keys().next().value as string);
  value.then(
    () => {
      entry.doneAt = Date.now();
    },
    (error: unknown) => {
      if (error instanceof ProxyError && error.status === 404) {
        entry.doneAt = Date.now();
        entry.ttl = PERSON_NOT_FOUND_TTL_MS;
      } else if (personCache.get(lookupId) === entry) {
        personCache.delete(lookupId);
      }
    },
  );
  return value;
}

/** Empties the realtor person cache (tests). */
export const resetPersonCache = () => personCache.clear();

export async function personProfileRoute(request: Request) {
  await connection();
  const params = new URL(request.url).searchParams;
  return handle(async () => {
    const lookupId = z.string().regex(BACKEND_ID_PATTERN, "A valid realtor ID is required.").parse(params.get("lookupId"));
    return cachedPerson(lookupId);
  }, 60);
}

/** One realtor's public profile from the backend. Use cachedPerson, which caches it. */
async function loadPerson(lookupId: string) {
  const result = record(await upstream(`/brokers/get-broker/${encodeURIComponent(lookupId)}`, undefined, 60));
  const raw = Object.keys(record(result.data)).length ? record(result.data) : result;
  const role = text(raw.role);
  const person = record(role === "agent" ? raw.agent : role ? raw.manager : raw.manager ?? raw.agent);
  const info = record(raw.general_information);
  const id = text(person._id);
  if (!id) throw new ProxyError("Realtor not found.", 404);
  const firstName = text(person.fname), since = record(person.operating_since).value;
  const phone = (text(person.full_mobile_no) || text(person.mobile_no)).replace(/\D/g, "");
  const socials = publicSocials(info);
  // As on the directory card (publicFirm): the realtor's own specializations or, when they have none, their firm's.
  const specializations = [person.specialization, person.Specialization, info.specialization].map(membershipNames).find(names => names.length) ?? [];
  return { lookupId, id, firstName, name: [firstName, text(person.lname)].filter(Boolean).join(" ") || "Name unavailable", photo: image(person.logo),
    firmId: text(raw.firm_id) || text(record(raw.firm_id)._id), firmName: text(info.firm_name), since: typeof since === "number" ? String(since) : text(since),
    about: text(person.bio), languages: membershipNames(person.language), specializations, memberOf: membershipNames(person.member_of),
    subRegions: membershipNames(info.allSubRegions ?? person.Sub_regions ?? person.subRegions),
    localities: membershipNames(info.allLocalities ?? person.localities),
    projects: membershipNames(info.allProjects ?? person.projects),
    addresses: publicAddresses(raw.addresses), socials,
    maskedPhone: phone.length >= 10 ? `+${phone.slice(0, -10) || "91"}${phone.slice(-10, -5)}XXXXX` : "Not provided" };
}
export async function contactRoute(request: Request) {
  return handle(async () => {
    guardLead(request);
    const body = record(await json(request)); checkLeadBot(body);
    const input = realtorContactInput.parse({ ...body, source: "rezide" });
    const raw = record(await upstream("/lead/receive", input));
    return { message: text(raw.message) || "Your request has been sent." };
  });
}
export async function invitationRoute(request: Request) {
  return handle(async () => {
    guardLead(request);
    const body = record(await json(request)); checkLeadBot(body);
    const input = invitationInput.parse({ ...body, fullName: body.firstName ?? body.fullName });
    const raw = record(await upstream("/lead/developer-contact", input));
    return { message: text(raw.message) || "Your invitation request has been sent." };
  });
}
/** `sharedSeconds`: a public GET answer the same for every visitor, which a cache in front of the app may keep that long. */
async function handle(action: () => Promise<unknown>, sharedSeconds = 0) {
  try { return Response.json(await action(), { headers: sharedSeconds > 0 ? publicCache(sharedSeconds) : { "Cache-Control": "no-store" } }); }
  catch (error) {
    if (error instanceof z.ZodError) return Response.json({ message: error.issues[0]?.message || "Invalid request." }, { status: 422 });
    if (error instanceof ProxyError) return Response.json({ message: error.message }, { status: error.status });
    console.error("Realtor request failed", error);
    return Response.json({ message: "The realtor request could not be completed." }, { status: 500 });
  }
}
