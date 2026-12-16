import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BuildingDirectory } from "./building-directory";

let query = "";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query) }));
// The toolbar and drawer fetch suggestions and geography of their own; they aren't under test here.
// The toolbar's stand-in exposes its tab and property-type switches, and types and submits a search.
vi.mock("./directory-toolbar", () => ({
  DirectoryToolbar: ({ changeView, changeCategory, search, setSearch, searchFor }: { changeView: (view: string) => void; changeCategory: (type: string) => void; search: string; setSearch: (value: string) => void; searchFor: (value: string) => void }) => <>
    {["list", "map", "proj", "loc"].map(view => <button key={view} type="button" onClick={() => changeView(view)}>{`view ${view}`}</button>)}
    <button type="button" onClick={() => changeCategory("offices")}>type offices</button>
    {["Oberoi", "lodha", "Kalpataru"].map(term => <button key={term} type="button" onClick={() => { setSearch(term); searchFor(term); }}>{`search ${term}`}</button>)}
    <output aria-label="typed">{search}</output>
  </>,
}));
vi.mock("./building-filter-drawer", () => ({ BuildingFilterDrawer: () => null }));

const empty = { data: [], result_count: 0 };

function renderDirectory(search: string) {
  query = search;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><BuildingDirectory /></QueryClientProvider>);
}

/** The query string the last pushState navigated to. */
const pushedParams = (spy: ReturnType<typeof vi.spyOn>) => new URLSearchParams(String(spy.mock.calls.at(-1)?.[2]).split("?")[1]);

describe("BuildingDirectory search chip and empty state", () => {
  let pushState: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(empty), { status: 200 })));
    pushState = vi.spyOn(window.history, "pushState").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    pushState.mockRestore();
  });

  it("shows the applied search as a removable chip, and removing it clears only the search", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=proj&searchQuery=Lodha+Acenza&locality=Worli");
    expect(screen.getByText("“Lodha Acenza”")).toBeInTheDocument();
    expect(screen.getByText("Worli")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove filter: “Lodha Acenza”" }));
    const next = pushedParams(pushState);
    expect(next.has("searchQuery")).toBe(false);
    expect(next.get("locality")).toBe("Worli");
    expect(next.get("view")).toBe("proj");
  });

  it("explains an empty result and clears the search and filters from it", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=proj&searchQuery=Lodha+Acenza&locality=Worli");
    expect(await screen.findByRole("heading", { name: "No projects match your search." })).toBeInTheDocument();
    expect(screen.getByText(/We searched projects with homes listed for sale in/)).toHaveTextContent(
      "We searched projects with homes listed for sale in Mumbai matching “Lodha Acenza” with 1 filter. A project shows here only while it has active listings; try another name or locality.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Clear search and filters" }));
    const next = pushedParams(pushState);
    for (const key of ["searchQuery", "q", "region", "sub_region", "locality"]) expect(next.has(key)).toBe(false);
    expect(next.get("view")).toBe("proj");
  });

  it("shows no chip row or clear action without a search or filter", async () => {
    renderDirectory("city=Pune&intent=rent&type=homes&view=proj");
    expect(await screen.findByText(/homes listed for rent in/)).toHaveTextContent("We searched projects with homes listed for rent in Pune. A project shows here");
    expect(screen.queryByRole("button", { name: "Clear all" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear search and filters" })).not.toBeInTheDocument();
  });
});

describe("BuildingDirectory leaving the Projects tab", () => {
  let pushState: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(empty), { status: 200 })));
    pushState = vi.spyOn(window.history, "pushState").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    pushState.mockRestore();
  });

  it.each(["list", "map", "loc"])("drops the Projects search when switching to %s", async (view) => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=proj&searchQuery=Oberoi+360+West&page=2");
    await userEvent.click(screen.getByRole("button", { name: `view ${view}` }));
    const next = pushedParams(pushState);
    expect(next.get("view")).toBe(view);
    expect(next.has("searchQuery")).toBe(false);
    expect(next.has("q")).toBe(false);
    expect(next.get("page")).toBe("1");
    expect(next.get("city")).toBe("Mumbai");
  });

  it("stays put when Projects is chosen again", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=proj&searchQuery=Oberoi+360+West");
    await userEvent.click(screen.getByRole("button", { name: "view proj" }));
    expect(pushState).not.toHaveBeenCalled();
  });

  it("drops the search when another property type opens the List view", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=proj&searchQuery=Oberoi+360+West");
    await userEvent.click(screen.getByRole("button", { name: "type offices" }));
    const next = pushedParams(pushState);
    expect(next.get("view")).toBe("list");
    expect(next.get("type")).toBe("offices");
    expect(next.has("searchQuery")).toBe(false);
  });
});

describe("BuildingDirectory search terms", () => {
  let pushState: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(empty), { status: 200 })));
    pushState = vi.spyOn(window.history, "pushState").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    pushState.mockRestore();
  });

  it("adds a second search to the first instead of replacing it", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=proj&searchQuery=Lodha");
    await userEvent.click(screen.getByRole("button", { name: "search Oberoi" }));
    expect(pushedParams(pushState).get("searchQuery")).toBe("Lodha,Oberoi");
    expect(screen.getByLabelText("typed")).toHaveTextContent("");
  });

  it("ignores a search already applied, in any letter case", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=proj&searchQuery=Lodha");
    await userEvent.click(screen.getByRole("button", { name: "search lodha" }));
    expect(pushState).not.toHaveBeenCalled();
    expect(screen.getByLabelText("typed")).toHaveTextContent("");
  });

  it("keeps adding terms past three", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=proj&searchQuery=Lodha,Oberoi,Godrej");
    await userEvent.click(screen.getByRole("button", { name: "search Kalpataru" }));
    expect(pushedParams(pushState).get("searchQuery")).toBe("Lodha,Oberoi,Godrej,Kalpataru");
    expect(screen.getByLabelText("typed")).toHaveTextContent("");
  });

  it("shows a chip per term, and each chip removes only its own term", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=proj&searchQuery=Lodha,Oberoi,Godrej");
    for (const term of ["Lodha", "Oberoi", "Godrej"]) expect(screen.getByText(`“${term}”`)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove filter: “Oberoi”" }));
    expect(pushedParams(pushState).get("searchQuery")).toBe("Lodha,Godrej");
  });

  it("lists every term in the empty state", async () => {
    renderDirectory("city=Mumbai&intent=buy&type=homes&view=proj&searchQuery=Lodha,Oberoi,Godrej");
    expect(await screen.findByText(/We searched projects/)).toHaveTextContent("in Mumbai matching “Lodha”, “Oberoi” or “Godrej”. A project shows here");
  });
});
