import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { LivePersonProfile, RealtorProfilePopup } from "./person-profile";
import { api } from "@/lib/api/client";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/properties",
  useSearchParams: () => new URLSearchParams(),
}));

const ID = "67f0e8445817e6ef8d80f824";
const listing = { id: "67f0e8445817e6ef8d80f822", firmId: "f", brokerId: ID, name: "Oberoi Prisma", path: "/properties/oberoi-prisma" };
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
        <RealtorProfilePopup lookupId={ID} purpose="sale" label="Gautam Rao" listing={listing} />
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

  it("submits the phone icon enquiry to the listing endpoint", async () => {
    const backend = new MockAdapter(api);
    const endpoint = `/api/properties/${listing.id}/enquiry`;
    backend.onPost(endpoint).reply(200, { message: "Your enquiry has been sent successfully." });
    try {
      await open();
      await userEvent.click(await screen.findByRole("button", { name: "Contact Gautam Rao" }));
      await userEvent.type(await screen.findByRole("textbox", { name: /^Name/i }), "Asha Rao");
      await userEvent.type(screen.getByRole("textbox", { name: /mobile number/i }), "9820012345");
      await userEvent.click(screen.getByRole("button", { name: "Submit" }));
      expect(await screen.findByText("Request sent.")).toBeInTheDocument();
      expect(backend.history.post.map(({ url }) => url)).toEqual([endpoint]);
    } finally {
      backend.restore();
    }
  });

  it("doesn't cancel the listings request when the list mounts twice (React's development double mount)", async () => {
    await open();
    await waitFor(() => expect(listingCalls()).toHaveLength(1));
    const init = listingCalls()[0]![1] as RequestInit | undefined;
    expect(init?.signal).toBeUndefined();
  });
});

describe("the realtor's profile page", () => {
  let fetch: MockInstance<typeof globalThis.fetch>;
  afterEach(() => fetch.mockRestore());

  const show = async (details: object) => {
    fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => json(String(url).includes("/person?") ? { ...person, ...details } : page));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LivePersonProfile lookupId={ID} />
      </QueryClientProvider>,
    );
    await screen.findByText("Sub Regions");
  };
  const value = (label: string) => screen.getByText(label).nextElementSibling?.textContent;

  it("lists the realtor's sub regions and localities", async () => {
    const backend = new MockAdapter(api);
    backend.onPost("/api/brokers/area-counts", { brokerId: ID, kind: "sub-region", names: ["Andheri West", "Bandra East"] })
      .reply(200, { data: [{ _id: "Andheri West", listing_count: 2 }] });
    backend.onPost("/api/brokers/area-counts", { brokerId: ID, kind: "locality", names: ["Bandra Fort", "Khar Danda"] })
      .reply(200, { data: [] });
    try {
      await show({ subRegions: ["Andheri West", "Bandra East"], localities: ["Bandra Fort", "Khar Danda"] });
      const count = await screen.findByText("2");
      expect(count.closest("li")).toHaveTextContent("Andheri West");
      expect(screen.getByText("Bandra East")).toBeInTheDocument();
      expect(screen.getByText("Bandra Fort")).toBeInTheDocument();
      expect(screen.getByText("Khar Danda")).toBeInTheDocument();
    } finally {
      backend.restore();
    }
  });

  it("reads NA for what the realtor hasn't filled in", async () => {
    await show({});
    for (const label of ["Area of Specialization", "Sub Regions", "Localities", "Projects"]) expect(value(label)).toBe("NA");
  });

  it("only shows social icons for valid links", async () => {
    await show({
      socials: [
        { label: "LinkedIn", url: "https://linkedin.com/in/pooja" },
        { label: "Facebook", url: "" },
        { label: "Instagram", url: "javascript:alert(1)" },
      ],
    });
    const navigation = screen.getByRole("navigation", { name: "Realtor social links" });
    expect(navigation.querySelectorAll("a")).toHaveLength(1);
    expect(navigation.querySelectorAll('[role="img"]')).toHaveLength(0);
  });

  it("hides social icons when no valid links are available", async () => {
    await show({ socials: [] });
    expect(screen.queryByRole("navigation", { name: "Realtor social links" })).not.toBeInTheDocument();
  });

  it("uses the empty illustration when the profile photo is unavailable", async () => {
    await show({ photo: "" });
    expect(screen.getByRole("img", { name: "Gautam Rao: no photo available" })).toHaveAttribute("src", "/images/empty.gif");
  });
});
