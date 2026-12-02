import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { defaultPropertyCriteria } from "./criteria";
import { FilterDrawer } from "./filter-drawer";
import { BuildingFilterDrawer } from "./building-filter-drawer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import MockAdapter from "axios-mock-adapter";
import { api } from "@/lib/api/client";
import { getQueryClient } from "@/lib/query-client";

beforeAll(() => {
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
});

describe("FilterDrawer dropdowns", () => {
  it("discards geography drafts on close and only applies Reset on Show results", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const update = vi.fn();
    const close = vi.fn();
    const selected = { region: ["South Mumbai"], sub_region: ["Parel"], locality: [] };
    const view = (open: boolean) => <QueryClientProvider client={client}><BuildingFilterDrawer open={open} onOpenChange={close} city="Mumbai" selected={selected} update={update} total={12} /></QueryClientProvider>;
    const { rerender } = render(view(true));
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(update).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Show results" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(close).toHaveBeenCalledWith(false);
    expect(update).not.toHaveBeenCalled();
    rerender(view(false));
    rerender(view(true));
    expect(screen.getByRole("button", { name: "Show 12 results" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await userEvent.click(screen.getByRole("button", { name: "Show results" }));
    expect(update).toHaveBeenCalledExactlyOnceWith({ region: [], sub_region: [], locality: [] });
    client.clear();
  });
  it("list view has no locality filter and shows options as pills", async () => {
    const update = vi.fn();
    render(<FilterDrawer open onOpenChange={vi.fn()} criteria={defaultPropertyCriteria({ city: "Mumbai" })} update={update} total={10} pending={false} prefetchedLocalities={["Juhu", "Parel"]} />);
    expect(screen.queryByText("Locality")).toBeNull();
    expect(screen.queryByRole("button", { name: "Juhu" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Property type" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Penthouse" }));
    expect(update).toHaveBeenLastCalledWith({ unitTypes: ["Pent House"] });
    expect(screen.getByRole("button", { name: "2 BHK" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Minimum budget" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Minimum area" })).toBeInTheDocument();
  });

  it("uses IDs for locality filters, clears dependent IDs, and has no locality dropdown", async () => {
    getQueryClient().clear();
    const backend = new MockAdapter(api);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    try {
      backend.onGet("/api/cities").reply(200, { data: [{ _id: "city-id", label: "Mumbai" }] });
      backend.onGet("/master/region").reply(200, { data: [{ _id: "region-id", name: "South Mumbai" }] });
      backend.onPost("/repository/sub_region/regions", { regions: ["region-id"] }).reply(200, [{ _id: "sub-id", name: "Parel" }]);
      const update = vi.fn();
      render(<QueryClientProvider client={client}><BuildingFilterDrawer localities open onOpenChange={vi.fn()} city="Mumbai" selected={{ region: ["region-id"], sub_region: ["sub-id"], locality: [] }} update={update} total={12} /></QueryClientProvider>);
      expect(backend.history.get).toHaveLength(0);
      await userEvent.click(screen.getByRole("button", { name: "Sub-region" }));
      expect(await screen.findByRole("checkbox", { name: "Parel" })).toHaveAttribute("aria-checked", "true");
      expect(screen.queryByText("Locality", { selector: "legend" })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("checkbox", { name: "Parel" }));
      expect(update).not.toHaveBeenCalled();
      await userEvent.keyboard("{Escape}");
      await userEvent.click(screen.getByRole("button", { name: "Region" }));
      await userEvent.click(await screen.findByRole("checkbox", { name: "South Mumbai" }));
      expect(update).not.toHaveBeenCalled();
      await userEvent.keyboard("{Escape}");
      await userEvent.click(screen.getByRole("button", { name: "Show results" }));
      expect(update).toHaveBeenCalledExactlyOnceWith({ region: [], sub_region: [], locality: [] });
      expect(backend.history.post).toHaveLength(1);
      expect(backend.history.post[0].url).toBe("/repository/sub_region/regions");
    } finally { backend.restore(); client.clear(); getQueryClient().clear(); }
  });
  it("restores building geography IDs from URL names and clears children on a region change", async () => {
    getQueryClient().clear();
    const backend = new MockAdapter(api);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    try {
      backend.onGet("/api/cities").reply(200, { data: [{ _id: "city-id", label: "Mumbai" }] });
      backend.onGet("/master/region", { params: { city: "city-id" } }).reply(200, { data: [{ _id: "region-id", name: "South Mumbai" }] });
      backend.onPost("/repository/sub_region/regions", { regions: ["region-id"] }).reply(200, [{ _id: "sub-id", name: "Parel" }]);
      backend.onPost("/repository/locality/sub-regions", { subRegions: ["sub-id"] }).reply(200, [{ _id: "locality-id", general_information: { locality_name: "Lalbaug" } }]);
      const update = vi.fn();
      render(<QueryClientProvider client={client}><BuildingFilterDrawer open onOpenChange={vi.fn()} city="Mumbai" selected={{ region: ["South Mumbai"], sub_region: ["Parel"], locality: ["Lalbaug"] }} update={update} total={3} /></QueryClientProvider>);
      expect(backend.history.get).toHaveLength(0);
      await userEvent.click(screen.getByRole("button", { name: "Locality" }));
      expect(await screen.findByRole("checkbox", { name: "Lalbaug" })).toHaveAttribute("aria-checked", "true");
      expect(backend.history.post.map(request => JSON.parse(request.data))).toEqual([{ regions: ["region-id"] }, { subRegions: ["sub-id"] }]);
      await userEvent.keyboard("{Escape}");
      await userEvent.click(screen.getByRole("button", { name: "Region" }));
      await userEvent.click(await screen.findByRole("checkbox", { name: "South Mumbai" }));
      expect(update).not.toHaveBeenCalled();
      await userEvent.keyboard("{Escape}");
      await userEvent.click(screen.getByRole("button", { name: "Show results" }));
      expect(update).toHaveBeenCalledExactlyOnceWith({ region: [], sub_region: [], locality: [] });
      expect(screen.queryByText("Sale Filters")).not.toBeInTheDocument();
    } finally { backend.restore(); client.clear(); getQueryClient().clear(); }
  });
  it("keeps option and reset changes separate from the Show results apply action", async () => {
    const user = userEvent.setup();
    const draftUpdate = vi.fn();
    const apply = vi.fn();
    render(<FilterDrawer open onOpenChange={vi.fn()} criteria={defaultPropertyCriteria()} update={draftUpdate} onApply={apply} total={10} pending={false} prefetchedLocalities={["Juhu"]} />);
    await user.click(screen.getByRole("button", { name: "Villa" }));
    expect(draftUpdate).toHaveBeenLastCalledWith({ unitTypes: ["Villa"] });
    expect(apply).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(apply).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Show 10 results" }));
    expect(apply).toHaveBeenCalledOnce();
  });

  it("uses the custom option panel and preserves numeric budget and area values", async () => {
    const user = userEvent.setup();
    const update = vi.fn();
    render(
      <FilterDrawer
        open
        onOpenChange={vi.fn()}
        criteria={defaultPropertyCriteria({ city: "Mumbai" })}
        update={update}
        total={10}
        pending={false}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Minimum budget" }));

    await user.click(screen.getByRole("checkbox", { name: "₹1 Cr" }));
    expect(update).toHaveBeenLastCalledWith({ budgetMin: 10_000_000, budgetMax: undefined });

    await user.click(screen.getByRole("button", { name: "Minimum area" }));

    await user.click(screen.getByRole("checkbox", { name: "100 sq ft" }));
    expect(update).toHaveBeenLastCalledWith({ areaMin: 100, areaMax: undefined });
  });
});


it("offers only the filters the spatial backend supports, as pills", async () => {
  const update = vi.fn();
  render(<FilterDrawer open onOpenChange={vi.fn()} criteria={defaultPropertyCriteria({ view: "map" })} update={update} total={4} pending={false} prefetchedLocalities={["Juhu"]} />);
  expect(screen.queryByRole("button", { name: "Property type" })).toBeNull();
  for (const group of ["Property type", "BHK", "Furnishing", "Listing with"]) expect(screen.getByText(group, { selector: "legend" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Apartment" })).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByRole("button", { name: "VR Tour" })).toBeInTheDocument();
  for (const removed of ["Availability", "Bathrooms", "No. of balconies", "No. of parkings", "Locality", "Floor range", "Age of building"]) {
    expect(screen.queryByText(removed)).toBeNull();
  }
  expect(screen.queryByLabelText("Minimum area")).toBeNull();
  expect(screen.getByRole("button", { name: "Minimum budget" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Fully Furnished" }));
  expect(update).toHaveBeenCalledWith({ furnishing: ["650eb6cda1a78c56b3fac97d"] });
});
