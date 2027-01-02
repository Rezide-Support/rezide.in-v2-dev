import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Property } from "@/types/models";
import { ListingComparison } from "./listing-comparison";

const mocks = vi.hoisted(() => ({ searchProjects: vi.fn() }));

// Only signed-in visitors see the comparison.
vi.mock("@/stores/session", async (original) => ({ ...(await original<typeof import("@/stores/session")>()), useSession: () => ({ status: "authenticated" }) }));
vi.mock("./listing-file-viewer", () => ({ ListingComparisonPdfButton: () => null }));
vi.mock("@/lib/queries", async (original) => {
  const real = await original<typeof import("@/lib/queries")>();
  const search = (criteria: { q: string }) => ({ queryKey: ["test-projects", criteria], queryFn: () => mocks.searchProjects(criteria.q) });
  return { ...real, projectQueries: { ...real.projectQueries, search } };
});

const property = { id: "1", city: "Mumbai", intent: "buy", category: "homes", title: "2 BHK" } as Property;
const searched = () => mocks.searchProjects.mock.calls.map(([q]) => q);

async function openPicker() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ListingComparison property={property} /></QueryClientProvider>);
  await userEvent.click(screen.getAllByRole("button", { name: "Select comparison project" })[0]);
  return screen.getByRole("textbox", { name: "Search project" });
}

describe("the comparison's project search (performance audit PERF-59)", () => {
  beforeEach(() => {
    mocks.searchProjects.mockReset().mockImplementation(async (q: string) => ({ items: q === "none" ? [] : [{ id: "p1", name: "Lodha Acenza" }] }));
  });

  it("searches once typing pauses, not on every letter, and the result can be picked", async () => {
    const input = await openPicker();
    expect(screen.getByText("Please search project.")).toBeInTheDocument();
    await userEvent.type(input, "Lodha");
    await userEvent.click(await screen.findByRole("option", { name: "Lodha Acenza" }));
    expect(searched()).toEqual(["Lodha"]);
    expect(screen.getAllByRole("button", { name: "Select comparison project" })[0]).toHaveTextContent("Lodha Acenza");
  });

  it("says when nothing matches, and searches nothing for an empty box", async () => {
    const input = await openPicker();
    await userEvent.type(input, "   ");
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(searched()).toEqual([]);
    await userEvent.type(input, "none");
    // While it waits it says so, never "No project found."
    expect(screen.getByText("Loading...")).toBeInTheDocument();
    expect(await screen.findByText("No project found.")).toBeInTheDocument();
    expect(searched()).toEqual(["none"]);
  });

  it("offers a retry when the search fails", async () => {
    mocks.searchProjects.mockRejectedValueOnce(new Error("down"));
    const input = await openPicker();
    await userEvent.type(input, "Lodha");
    await userEvent.click((await screen.findAllByText("Retry projects"))[0]);
    // The click closed the list; it reopens with the text and the new results.
    await userEvent.click(screen.getAllByRole("button", { name: "Select comparison project" })[0]);
    expect(await screen.findByRole("option", { name: "Lodha Acenza" })).toBeInTheDocument();
    expect(searched()).toEqual(["Lodha", "Lodha"]);
  });
});
