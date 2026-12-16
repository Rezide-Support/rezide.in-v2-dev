import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchSuggestion } from "@/services/locations";
import { LocalityDirectory } from "./locality-directory";

const ANDHERI_WEST = "65646c8b248dc115592c2dda";
const WESTERN = "64f6424f48386fc8e0761111";

let query = "";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query) }));
vi.mock("@/services/locations", async (original) => ({
  ...(await original<typeof import("@/services/locations")>()),
  fetchCityId: async () => "mumbai-id",
  fetchRegions: async () => [{ id: WESTERN, name: "Western Suburbs" }],
  fetchSubRegions: async () => [{ id: ANDHERI_WEST, name: "Andheri West" }],
}));
vi.mock("./building-filter-drawer", () => ({ BuildingFilterDrawer: () => null }));
// Stands in for the toolbar's search box: a picked suggestion passes it along, a typed submit passes text only.
vi.mock("./directory-toolbar", () => ({
  DirectoryToolbar: ({ searchFor, changeView }: { searchFor: (value: string, suggestion?: SearchSuggestion) => void; changeView: (view: string) => void }) => <>
    {["list", "map", "proj", "loc"].map(view => <button key={view} type="button" onClick={() => changeView(view)}>{`view ${view}`}</button>)}
    <button type="button" onClick={() => searchFor("Andheri West", { id: ANDHERI_WEST, name: "Andheri West", kind: "subRegion" })}>pick area</button>
    <button type="button" onClick={() => searchFor("Lower Parel", { id: "loc-1", name: "Lower Parel", kind: "locality" })}>pick locality</button>
    <button type="button" onClick={() => searchFor("  andheri WEST ")}>type area</button>
    <button type="button" onClick={() => searchFor("Lodha Acenza")}>type other</button>
  </>,
}));

const suggestions = [
  { source: "project", name: "Andheri Ekta", id: "p1" },
  { source: "Sub Region", name: "Andheri West", id: ANDHERI_WEST },
];

function renderDirectory(search: string) {
  query = search;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><LocalityDirectory /></QueryClientProvider>);
}

/** The query string the last pushState navigated to. */
const pushedParams = (spy: ReturnType<typeof vi.spyOn>) => new URLSearchParams(String(spy.mock.calls.at(-1)?.[2]).split("?")[1]);

describe("LocalityDirectory search", () => {
  let pushState: ReturnType<typeof vi.spyOn>;
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(String(url).startsWith("/api/search") ? { result: suggestions } : { data: [], result_count: 0 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    pushState = vi.spyOn(window.history, "pushState").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    pushState.mockRestore();
  });

  it("shows the applied search as a removable chip that clears only the search", async () => {
    renderDirectory(`city=Mumbai&intent=buy&type=homes&view=loc&searchQuery=Lodha+Acenza&sub_region=${ANDHERI_WEST}`);
    expect(screen.getByText("“Lodha Acenza”")).toBeInTheDocument();
    expect(await screen.findByText("Andheri West")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove filter: “Lodha Acenza”" }));
    const next = pushedParams(pushState);
    expect(next.has("searchQuery")).toBe(false);
    expect(next.get("sub_region")).toBe(ANDHERI_WEST);
  });

  it("explains an empty result and clears the search and filters from it", async () => {
    renderDirectory(`city=Mumbai&intent=buy&type=homes&view=loc&searchQuery=Lodha+Acenza&region=${WESTERN}`);
    expect(await screen.findByRole("heading", { name: "No localities match your search." })).toBeInTheDocument();
    expect(screen.getByText(/We searched localities in/)).toHaveTextContent(
      "We searched localities in Mumbai matching “Lodha Acenza” with 1 filter. Search an exact locality name, or pick an area from the suggestions to see its localities.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    const next = pushedParams(pushState);
    for (const key of ["searchQuery", "q", "region", "sub_region"]) expect(next.has(key)).toBe(false);
    expect(next.get("view")).toBe("loc");
  });

  it("applies a picked area as an area filter instead of a text search", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=loc&searchQuery=Worli");
    await userEvent.click(screen.getByRole("button", { name: "pick area" }));
    const next = pushedParams(pushState);
    expect(next.get("sub_region")).toBe(ANDHERI_WEST);
    expect(next.has("searchQuery")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining("/api/search"), expect.anything());
  });

  it("adds a picked area to the areas already selected, once", async () => {
    renderDirectory(`city=Mumbai&intent=buy&type=homes&view=loc&sub_region=other-area,${ANDHERI_WEST}`);
    await userEvent.click(screen.getByRole("button", { name: "pick area" }));
    expect(pushedParams(pushState).get("sub_region")).toBe(`other-area,${ANDHERI_WEST}`);
  });

  it("applies typed text that names an area, in any letter case", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=loc");
    await userEvent.click(screen.getByRole("button", { name: "type area" }));
    await vi.waitFor(() => expect(pushState).toHaveBeenCalled());
    const next = pushedParams(pushState);
    expect(next.get("sub_region")).toBe(ANDHERI_WEST);
    expect(next.has("searchQuery")).toBe(false);
  });

  it("searches picked localities and other typed text by name, as before", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=loc");
    await userEvent.click(screen.getByRole("button", { name: "pick locality" }));
    expect(pushedParams(pushState).get("searchQuery")).toBe("Lower Parel");
    await userEvent.click(screen.getByRole("button", { name: "type other" }));
    await vi.waitFor(() => expect(pushedParams(pushState).get("searchQuery")).toBe("Lodha Acenza"));
    expect(pushedParams(pushState).has("sub_region")).toBe(false);
  });

  it.each(["list", "map", "proj"])("drops the Location search and areas when switching to %s", async (view) => {
    renderDirectory(`city=Mumbai&intent=buy&type=homes&view=loc&searchQuery=Lower+Parel&sub_region=${ANDHERI_WEST}&page=3`);
    await userEvent.click(screen.getByRole("button", { name: `view ${view}` }));
    const next = pushedParams(pushState);
    expect(next.get("view")).toBe(view);
    for (const key of ["searchQuery", "q", "sub_region"]) expect(next.has(key)).toBe(false);
    expect(next.get("page")).toBe("1");
    expect(next.get("city")).toBe("Mumbai");
  });

  it("stays put when Location is chosen again", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=loc&searchQuery=Lower+Parel");
    await userEvent.click(screen.getByRole("button", { name: "view loc" }));
    expect(pushState).not.toHaveBeenCalled();
  });

  it("still searches the typed text when suggestions can't load", async () => {
    fetchMock.mockImplementation(async (url: string) => String(url).startsWith("/api/search") ? new Response("{}", { status: 502 }) : new Response(JSON.stringify({ data: [], result_count: 0 }), { status: 200 }));
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=loc");
    await userEvent.click(screen.getByRole("button", { name: "type area" }));
    await vi.waitFor(() => expect(pushedParams(pushState).get("searchQuery")).toBe("andheri WEST"));
  });
});

describe("LocalityDirectory search terms", () => {
  let pushState: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(String(url).startsWith("/api/search") ? { result: suggestions } : { data: [], result_count: 0 }), { status: 200 })));
    pushState = vi.spyOn(window.history, "pushState").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    pushState.mockRestore();
  });

  it("adds a second search to the first instead of replacing it", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=loc&searchQuery=Lower+Parel");
    await userEvent.click(screen.getByRole("button", { name: "type other" }));
    await vi.waitFor(() => expect(pushedParams(pushState).get("searchQuery")).toBe("Lower Parel,Lodha Acenza"));
  });

  it("keeps adding terms past three", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=loc&searchQuery=Versova,Lower+Parel,JVLR");
    await userEvent.click(screen.getByRole("button", { name: "type other" }));
    await vi.waitFor(() => expect(pushedParams(pushState).get("searchQuery")).toBe("Versova,Lower Parel,JVLR,Lodha Acenza"));
  });

  it("shows a chip per term, each removing only its own, and lists them in the empty state", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=loc&searchQuery=Versova,Lower+Parel");
    expect(await screen.findByText(/We searched localities in/)).toHaveTextContent("in Mumbai matching “Versova” or “Lower Parel”.");
    await userEvent.click(screen.getByRole("button", { name: "Remove filter: “Versova”" }));
    expect(pushedParams(pushState).get("searchQuery")).toBe("Lower Parel");
  });
});
