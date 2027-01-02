/**
 * Where a 401 sends the user: the sign-in page with `next` set to the page they
 * were on (realtor sign-in for /dashboard). Returns null on the auth pages
 * themselves so a 401 there can't loop.
 */
export function signInPathFor(pathname: string, search = ""): string | null {
  if (pathname === "/login" || pathname === "/signup") return null;
  const next = encodeURIComponent(`${pathname}${search}`);
  return pathname.startsWith("/dashboard") ? `/login?role=realtor&next=${next}` : `/login?next=${next}`;
}

/** Pages that show only the signed-in user's own data, so nothing is left to show after sign-out. */
const PRIVATE_PREFIXES = ["/account", "/dashboard"];

/**
 * Where the user goes after choosing Logout: the home page from a private page, otherwise null,
 * meaning they stay on the page they are on (it re-renders as signed out).
 */
export function pathAfterSignOut(pathname: string): string | null {
  return PRIVATE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ? "/" : null;
}
