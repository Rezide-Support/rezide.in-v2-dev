import { publicCache } from "@/lib/api/cache-headers";
import { ApiError } from "@/lib/api/client";
import { ProxyError } from "@/lib/api/proxy-error";
import { guardSearch } from "@/lib/api/search-guard";
import { parseProjectCriteria, parsePropertyCriteria } from "@/features/search/criteria";
import { MAX_PROJECT_CHECKS, projectIdsMatching, projectIdsWithListings } from "@/services/suggestion-checks";

/**
 * GET /api/search/check?for=projects|properties&<that search page's query string>&s_id=…&s_name=…
 *
 * Which suggested projects (s_id and s_name, in pairs) the search box's search would find, so
 * the typeahead leaves out the ones that would find nothing (a Ready to Move project on the
 * Under Construction tab, or a project with no listings for sale). Answers { ids }.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  try {
    guardSearch(request);
    const ids = params.getAll("s_id");
    const names = params.getAll("s_name");
    const kind = params.get("for");
    if ((kind !== "projects" && kind !== "properties") || ids.length !== names.length || ids.length > MAX_PROJECT_CHECKS || names.some((n) => n.length > 200)) {
      return Response.json({ message: "Invalid suggestion check." }, { status: 400 });
    }
    const projects = ids.map((id, i) => ({ id, name: names[i] }));
    const found = kind === "projects"
      ? await projectIdsMatching(parseProjectCriteria(params), projects)
      : await projectIdsWithListings(parsePropertyCriteria(params), projects);
    return Response.json({ ids: found }, { headers: publicCache(60) });
  } catch (error) {
    if (error instanceof ProxyError) return Response.json({ message: error.message }, { status: error.status });
    if (!(error instanceof ApiError)) console.error("GET /api/search/check failed", error);
    return Response.json({ message: "Couldn't check the suggestions." }, { status: 502 });
  }
}
