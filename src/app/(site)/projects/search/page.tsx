import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { ProjectSearch } from "@/features/projects/project-search";
import { parseProjectCriteria } from "@/features/search/criteria";
import { projectQueries } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Search projects",
  description: "Filter residential projects by status, budget, location, views and possession year.",
};

/**
 * The first page of results, loaded on the server and handed to the browser's query cache under the
 * same key the page asks for (projectQueries.search). The cards and their photos arrive in the HTML,
 * so the browser doesn't wait for its JavaScript and then an /api/projects round trip before it can
 * show them (performance audit PERF-36; as /properties does). This is the same single search the
 * browser made before, now made here and shared through the server's search cache. If it fails,
 * nothing is handed over and the browser loads the results itself, as before.
 */
async function PrefetchedSearch({ searchParams }: { searchParams: PageProps<"/projects/search">["searchParams"] }) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, v);
  }
  // Per request, never prerendered: the search cache and TanStack Query read the clock (Date.now()),
  // which Next refuses while prerendering. As on /properties.
  await connection();
  const queryClient = new QueryClient();
  await queryClient.prefetchQuery(projectQueries.search(parseProjectCriteria(query)));
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <ProjectSearch />
    </HydrationBoundary>
  );
}

/**
 * Results depend on the query string, so the interactive view streams inside Suspense. The fallback is
 * taller than the screen, so the footer waits below it instead of jumping down when the results
 * arrive (performance audit PERF-54).
 */
export default function ProjectSearchPage({ searchParams }: PageProps<"/projects/search">) {
  return (
    <Suspense fallback={<div className="mx-auto h-[200vh] w-full max-w-[1280px] animate-pulse px-4 pt-40" aria-busy="true" />}>
      <PrefetchedSearch searchParams={searchParams} />
    </Suspense>
  );
}
