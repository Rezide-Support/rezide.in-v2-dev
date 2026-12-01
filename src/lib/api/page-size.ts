/**
 * The most rows any single backend request may ask for. Larger pages (250, 2,500, 5,000) made each
 * backend request run long, heavy Mongo queries and pushed the database to 100% CPU at launch.
 * Every request through the shared client (src/lib/api/client.ts) and the server's upstream()
 * helper is clamped to this; code that walks pages must step by it too (or it skips rows).
 */
export const MAX_PAGE_SIZE = 100;

/** Query/body keys that set a page size on the Rezide backend. */
const PAGE_SIZE_KEYS = ["pageSize", "limit"] as const;

const clamp = (value: unknown): unknown => {
  const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= MAX_PAGE_SIZE) return value;
  return typeof value === "string" ? String(MAX_PAGE_SIZE) : MAX_PAGE_SIZE;
};

/** A copy of `params` (query params or a JSON body) with page sizes clamped; other values untouched. */
export function capPageSizeIn<T>(params: T): T {
  if (!params || typeof params !== "object" || Array.isArray(params)) return params;
  if (typeof FormData !== "undefined" && params instanceof FormData) return params;
  if (typeof URLSearchParams !== "undefined" && params instanceof URLSearchParams) {
    const copy = new URLSearchParams(params);
    for (const key of PAGE_SIZE_KEYS) if (copy.has(key)) copy.set(key, String(clamp(copy.get(key))));
    return copy as T;
  }
  const record = params as Record<string, unknown>;
  if (!PAGE_SIZE_KEYS.some((key) => key in record)) return params;
  const copy = { ...record };
  for (const key of PAGE_SIZE_KEYS) if (key in copy) copy[key] = clamp(copy[key]);
  return copy as T;
}

/** `url` with any pageSize/limit in its query string clamped. Relative and absolute URLs. */
export function capPageSizeInUrl(url: string): string {
  const q = url.indexOf("?");
  if (q < 0 || !/(^|[?&])(pageSize|limit)=/.test(url.slice(q))) return url;
  const hash = url.indexOf("#", q);
  const query = new URLSearchParams(url.slice(q + 1, hash < 0 ? undefined : hash));
  // Rewritten only when a value is over the cap, so other parameters keep their exact encoding.
  if (!PAGE_SIZE_KEYS.some((key) => query.getAll(key).some((v) => clamp(v) !== v))) return url;
  const capped = capPageSizeIn(query);
  return `${url.slice(0, q)}?${capped.toString()}${hash < 0 ? "" : url.slice(hash)}`;
}
