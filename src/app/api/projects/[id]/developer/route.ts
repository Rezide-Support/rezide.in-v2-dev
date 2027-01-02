import { publicCache } from "@/lib/api/cache-headers";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { projectSearchHref } from "@/features/search/criteria";
import { findProjectDeveloperId } from "@/services/projects";

/** How long a shared cache in front of the app may reuse an answered redirect (the server keeps it as long). */
const REDIRECT_CACHE_SECONDS = 600;

/**
 * GET /api/projects/:id/developer?name=&city=
 *
 * The search card's developer link: opens the project's developer page. Without a developer id it
 * falls back to searching projects by the developer's name, as the project page's "About
 * developer" link does. An invalid id never reaches the backend. A failed lookup also falls back,
 * but isn't cached anywhere, so the next click tries again.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/projects/[id]/developer">) {
  const { id } = await params;
  const query = new URL(request.url).searchParams;
  const name = (query.get("name") ?? "").trim().slice(0, 100);
  const city = (query.get("city") ?? "").trim().slice(0, 100);
  let developerId: string | undefined;
  let failed = false;
  if (BACKEND_ID_PATTERN.test(id)) {
    try {
      developerId = await findProjectDeveloperId(id);
    } catch {
      failed = true;
    }
  }
  // A bare /developers/<id> is turned into the page's full address by src/proxy.ts.
  const path = developerId ? `/developers/${developerId}` : projectSearchHref({ ...(city ? { city } : {}), q: name });
  return new Response(null, {
    status: 307,
    headers: {
      // Relative on purpose: behind the Docker/nginx proxy request.url is the internal address
      // (http://localhost:3051), and an absolute URL built from it sent visitors there.
      Location: path,
      ...(failed ? { "Cache-Control": "no-store" } : publicCache(REDIRECT_CACHE_SECONDS)),
    },
  });
}
