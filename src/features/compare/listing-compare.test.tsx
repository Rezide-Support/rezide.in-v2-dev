import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSavedStore } from "@/stores/saved";
import { ListingCompare } from "./listing-compare";

const mocks = vi.hoisted(() => ({ fetchCompareListings: vi.fn() }));
vi.mock("@/services/catalog", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/services/catalog")>()), fetchCompareListings: mocks.fetchCompareListings }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/compare",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

const A = "65b0c0ffee00000000000001";
const B = "65b0c0ffee00000000000002";
const item = (id: string) => ({ kind: "property" as const, id, title: id, intent: "buy" as const, savedAt: "2026-12-25T00:00:00.000Z" });

describe("the Sale / Rental compare table's data (performance audit PERF-22)", () => {
  let client: QueryClient;
  const show = () => render(<QueryClientProvider client={client}><ListingCompare purpose="sale" /></QueryClientProvider>);
  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mocks.fetchCompareListings.mockReset().mockResolvedValue({ roomLabels: [], listings: [] });
    useSavedStore.setState({ compare: [item(A), item(B)] });
  });
  afterEach(() => useSavedStore.setState({ compare: [] }));

  it("isn't downloaded again when the visitor comes back within a minute", async () => {
    const first = show();
    await waitFor(() => expect(mocks.fetchCompareListings).toHaveBeenCalledTimes(1));
    expect(mocks.fetchCompareListings).toHaveBeenCalledWith([A, B]);
    first.unmount();
    // Back from a listing page: the same compared listings, seconds later.
    show();
    await screen.findAllByRole("button");
    await new Promise((r) => setTimeout(r, 50));
    expect(mocks.fetchCompareListings).toHaveBeenCalledTimes(1);
  });

  it("is downloaded again once it is over a minute old", async () => {
    const first = show();
    await waitFor(() => expect(mocks.fetchCompareListings).toHaveBeenCalledTimes(1));
    first.unmount();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61_000);
    try {
      show();
      await waitFor(() => expect(mocks.fetchCompareListings).toHaveBeenCalledTimes(2));
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("loads the new set when a listing is added or removed", async () => {
    show();
    await waitFor(() => expect(mocks.fetchCompareListings).toHaveBeenCalledTimes(1));
    useSavedStore.setState({ compare: [item(A)] });
    await waitFor(() => expect(mocks.fetchCompareListings).toHaveBeenCalledTimes(2));
    expect(mocks.fetchCompareListings).toHaveBeenLastCalledWith([A]);
  });
});
