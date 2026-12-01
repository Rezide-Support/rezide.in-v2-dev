/**
 * Response headers for public GET routes whose answer is the same for every visitor (no session is
 * forwarded to the backend from this server). `s-maxage` lets a shared cache in front of the app
 * (nginx proxy_cache, a CDN) answer repeats without reaching Node or the backend; browsers keep
 * relying on React Query, so `max-age` stays 0 and what a visitor sees doesn't change.
 */
export const publicCache = (seconds: number) => ({
  "Cache-Control": `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds * 5}`,
});
