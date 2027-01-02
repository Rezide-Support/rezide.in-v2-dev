import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectSearch } from "@/features/projects/project-search";
import { PropertySearch } from "./property-search";

/*
 * Performance audit PERF-72: typing in the search box re-renders only the box, never the results.
 * These render the real pages, with stand-ins for the cards (which count their renders), the map and the backend.
 */
const mocks = vi.hoisted(() => ({ cardRenders: 0 }));

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react");
  const subscribe = (listener: () => void) => {
    window.addEventListener("test:url", listener);
    return () => window.removeEventListener("test:url", listener);
  };
  return {
    usePathname: () => "/properties",
    useRouter: () => ({ push() {}, prefetch() {} }),
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  };
});
vi.mock("@/features/properties/property-card", () => ({
  PropertyCard: ({ property }: { property: { id: string } }) => {
    mocks.cardRenders++;
    return <p>card {property.id}</p>;
  },
  PropertyCardSkeleton: () => null,
}));
vi.mock("@/features/projects/project-card", () => ({
  ProjectCard: ({ project }: { project: { id: string } }) => {
    mocks.cardRenders++;
    return <p>card {project.id}</p>;
  },
}));
vi.mock("./highlighted-results", () => ({
  HighlightableCard: () => null,
  HighlightedMap: ({ renderToolbar }: { renderToolbar: (controls: { focused: boolean; clearFocus: () => void }) => ReactNode }) => <div>{renderToolbar({ focused: false, clearFocus() {} })}</div>,
}));
vi.mock("@/lib/queries", async (original) => {
  const real = await original<typeof import("@/lib/queries")>();
  const page = { items: [{ id: "a", locality: "Worli" }, { id: "b", locality: "Powai" }], total: 2, page: 1, perPage: 9, pageCount: 1 };
  const search = (criteria: unknown) => ({ queryKey: ["test-search", criteria], queryFn: async () => page });
  return { ...real, propertyQueries: { ...real.propertyQueries, search }, projectQueries: { ...real.projectQueries, search } };
});
vi.mock("@/services/locations", async (original) => ({
  ...(await original<typeof import("@/services/locations")>()),
  fetchSearchSuggestions: async () => [
    { id: "1", name: "Andheri East", kind: "locality" },
    { id: "2", name: "Andheri West", kind: "locality" },
  ],
}));

const goTo = (url: string) =>
  act(() => {
    window.history.replaceState(null, "", url);
    window.dispatchEvent(new Event("test:url"));
  });

function open(page: ReactNode, url: string) {
  goTo(url);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{page}</QueryClientProvider>);
}
const box = () => within(screen.getByRole("search")).getByRole("combobox");
const applied = () => new URLSearchParams(window.location.search).toString();

beforeEach(() => {
  mocks.cardRenders = 0;
  vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
  window.scrollTo = () => {};
  const push = window.history.pushState.bind(window.history);
  vi.spyOn(window.history, "pushState").mockImplementation((...args) => {
    push(...args);
    window.dispatchEvent(new Event("test:url"));
  });
  return () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  };
});

describe.each([
  ["properties", <PropertySearch key="p" />],
  ["projects", <ProjectSearch key="j" />],
])("typing in the %s search box", (_, page) => {
  it("doesn't re-render the result cards", async () => {
    open(page, "/properties?city=Mumbai");
    await screen.findByText("card a");
    const before = mocks.cardRenders;
    await userEvent.type(box(), "andheri");
    expect(await screen.findByRole("option", { name: /Andheri East/ })).toBeInTheDocument();
    expect(box()).toHaveValue("andheri");
    expect(mocks.cardRenders).toBe(before);
  });

  it("searches the typed text on Enter and empties the box", async () => {
    open(page, "/properties?city=Mumbai");
    await screen.findByText("card a");
    await userEvent.type(box(), "Lodha{Enter}");
    expect(applied()).toContain("Lodha");
    expect(box()).toHaveValue("");
    expect(screen.getByText("“Lodha”")).toBeInTheDocument();
  });

  it("searches the suggestion picked with the arrow keys, or clicked", async () => {
    open(page, "/properties?city=Mumbai");
    await userEvent.type(box(), "andheri");
    await screen.findByRole("option", { name: /Andheri West/ });
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(applied()).toContain("Andheri+West");
    expect(box()).toHaveValue("");
    await userEvent.type(box(), "andheri");
    await userEvent.click(await screen.findByRole("option", { name: /Andheri East/ }));
    expect(applied()).toContain("Andheri+East");
    expect(box()).toHaveValue("");
  });
});

describe("the properties search box", () => {
  it("keeps the typed text when switching between List and Map", async () => {
    open(<PropertySearch />, "/properties?city=Mumbai");
    await userEvent.type(box(), "Worl");
    await userEvent.click(screen.getByRole("radio", { name: "Map" }));
    expect(screen.getByRole("button", { name: "List View" })).toBeInTheDocument();
    expect(box()).toHaveValue("Worl");
    await userEvent.click(screen.getByRole("button", { name: "List View" }));
    expect(box()).toHaveValue("Worl");
  });

  it("empties when the applied search changes elsewhere, and from its clear button", async () => {
    open(<PropertySearch />, "/properties?city=Mumbai");
    await userEvent.type(box(), "Worl");
    await userEvent.click(screen.getByRole("button", { name: "Clear search text" }));
    expect(box()).toHaveValue("");
    await userEvent.type(box(), "Pow{Enter}");
    await userEvent.type(box(), "abc");
    goTo("/properties?city=Mumbai");
    expect(box()).toHaveValue("");
  });
});
