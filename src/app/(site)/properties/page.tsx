import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { dehydrate, HydrationBoundary, QueryClient } from "@tanstack/react-query";
import { PropertyCardSkeleton } from "@/features/properties/property-card";
import { parsePropertyCriteria } from "@/features/search/criteria";
import { PropertySearch } from "@/features/search/property-search";
import { propertyQueries } from "@/lib/queries";

export const metadata: Metadata = {
  title: "Properties",
  description: "Search homes, offices, retail, industrial and land listings by locality, budget and more.",
};

function SearchFallback() {
  return (
    <div className="flex-1 px-4 pt-5 pb-24 md:px-8">
      <div className="mx-auto grid grid-cols-1 max-w-[1280px] gap-6 pt-40 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <PropertyCardSkeleton key={i} />
        ))}
      </div>
    </div>
  );
}

/**
 * The list view's first results, loaded on the server and handed to the browser's query cache under
 * the same key the page asks for (propertyQueries.search). The cards and their photos arrive in the
 * HTML, so the browser doesn't wait for its JavaScript and then an /api/properties round trip before
 * it can show them (Lighthouse mobile: LCP 6.5 s, 4.6 s of it "load delay"). This is the same single
 * search the browser made before, now made here and shared through the server's search cache. If it
 * fails, nothing is handed over and the browser loads the results itself, as before.
 */
async function PrefetchedSearch({ searchParams }: { searchParams: PageProps<"/properties">["searchParams"] }) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key, v);
  }
  const criteria = parsePropertyCriteria(query);
  // Only the plain list: the map, Location and Projects views load other data, in the browser.
  if (criteria.view !== "list") return <PropertySearch />;
  // Per request, never prerendered: the search cache and TanStack Query read the clock (Date.now()),
  // which Next refuses while prerendering. As on the project page.
  await connection();
  const queryClient = new QueryClient();
  await queryClient.prefetchQuery(propertyQueries.search(criteria));
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <PropertySearch />
    </HydrationBoundary>
  );
}

/** Results depend on the query string, so the interactive view streams inside Suspense. */
export default function PropertiesPage({ searchParams }: PageProps<"/properties">) {
  return (
    <Suspense fallback={<SearchFallback />}>
      <PrefetchedSearch searchParams={searchParams} />
    </Suspense>
  );
}
