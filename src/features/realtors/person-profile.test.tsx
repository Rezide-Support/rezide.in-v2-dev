import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { RealtorProfilePopup } from "./person-profile";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/properties",
  useSearchParams: () => new URLSearchParams(),
}));

const ID = "67f0e8445817e6ef8d80f824";
const person = { lookupId: ID, id: ID, firstName: "Gautam", name: "Gautam Rao", photo: "", firmId: "f", firmName: "AssetPro", since: "1994", about: "", languages: [], specializations: [], memberOf: [], subRegions: [], localities: [], projects: [], addresses: [], socials: [], maskedPhone: "+9198210XXXXX" };
const page = { items: [], sale: 0, rent: 0, total: 0, page: 1, perPage: 9, pageCount: 1 };
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

describe("the realtor popup on a listing card", () => {
  let fetch: MockInstance<typeof globalThis.fetch>;
  beforeEach(() => {
    fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => json(String(url).includes("/person?") ? person : page));
  });
  afterEach(() => fetch.mockRestore());

  const open = async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RealtorProfilePopup lookupId={ID} purpose="sale" label="Gautam Rao" />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "View realtor profile: Gautam Rao" }));
  };
  const listingCalls = () => fetch.mock.calls.filter(([url]) => String(url).startsWith("/api/brokers/listings"));

  it("looks the realtor's profile up when opened", async () => {
    await open();
    expect(await screen.findByText("+9198210XXXXX")).toBeInTheDocument();
    expect(String(fetch.mock.calls[0]![0])).toBe(`/api/brokers/person?lookupId=${ID}`);
  });

  it("doesn't cancel the listings request when the list mounts twice (React's development double mount)", async () => {
    await open();
    await waitFor(() => expect(listingCalls()).toHaveLength(1));
    const init = listingCalls()[0]![1] as RequestInit | undefined;
    expect(init?.signal).toBeUndefined();
  });
});
