/**
 * A CAMPAIGN LINK'S TAGS. Sign-up and checkout are on brokers.rezide.in, whose browser storage this site can't write to,
 * so the `utm_*` tags and `?coupon=` of a link that opens here are kept in this browser and put on every link to it.
 * Broker Corner keeps them from its own address from then on (its lib/utm.ts and urlCoupon.ts, whose rules these are):
 * a later campaign replaces the earlier tags whole, and a coupon lasts a week.
 */
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"] as const;
export type Utm = Partial<Record<(typeof UTM_KEYS)[number], string>>;
type Kept = { utm?: Utm; coupon?: { code: string; at: number } };

const KEY = "rezide.realtor_campaign";
const CHANGED = "rezide:realtor-campaign";
const MAX_LENGTH = 200;
const COUPON_MS = 7 * 24 * 60 * 60 * 1000;
const COUPON = /^[A-Za-z0-9][A-Za-z0-9_-]{1,39}$/;

function pickUtm(read: (key: string) => unknown): Utm | undefined {
  const utm: Utm = {};
  for (const key of UTM_KEYS) {
    const value = read(key);
    const text = typeof value === "string" ? value.trim().slice(0, MAX_LENGTH) : "";
    if (text) utm[key] = text;
  }
  return Object.keys(utm).length ? utm : undefined;
}

/** What an address carries. */
export function campaignFromSearch(search: string, now = Date.now()): Kept {
  const params = new URLSearchParams(search);
  const utm = pickUtm((key) => params.get(key));
  const code = (params.get("coupon") ?? "").trim();
  return { ...(utm ? { utm } : {}), ...(COUPON.test(code) ? { coupon: { code, at: now } } : {}) };
}

function stored(now: number): Kept {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Kept | null;
    if (!raw || typeof raw !== "object") return {};
    const utm = raw.utm && typeof raw.utm === "object" ? pickUtm((key) => (raw.utm as Record<string, unknown>)[key]) : undefined;
    const c = raw.coupon;
    const live = c && typeof c.code === "string" && COUPON.test(c.code) && typeof c.at === "number" && now - c.at < COUPON_MS;
    return { ...(utm ? { utm } : {}), ...(live ? { coupon: c } : {}) };
  } catch {
    return {}; // storage off or unreadable: only this page's own address counts
  }
}

/** The campaign in force: this page's address over what was kept from an earlier one. */
export function currentCampaign(now = Date.now()): Kept {
  return { ...stored(now), ...campaignFromSearch(window.location.search, now) };
}

/** Keeps this address's tags, if it has any. */
export function rememberCampaign() {
  const now = Date.now();
  if (!Object.keys(campaignFromSearch(window.location.search, now)).length) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(currentCampaign(now)));
  } catch {
    // storage off: links on this page still carry them
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function subscribeCampaign(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** A Broker Corner address with its own parameters, then the campaign's. */
export function brokerUrl(origin: string, path: string, params: Record<string, string | undefined> = {}, campaign: Kept = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  for (const [key, value] of Object.entries(campaign.utm ?? {})) query.set(key, value);
  if (campaign.coupon) query.set("coupon", campaign.coupon.code);
  const text = query.toString();
  return `${origin}${path}${text ? `?${text}` : ""}`;
}
