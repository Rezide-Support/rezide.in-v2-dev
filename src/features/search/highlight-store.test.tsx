import { act, render } from "@testing-library/react";
import { Profiler } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Property } from "@/types/models";
import { createHighlightStore, useHighlight, type HighlightStore } from "./highlight-store";
import { projectHeadIds } from "./match";

describe("the hovered result (performance audit PERF-11)", () => {
  it("tells listeners only when the hovered result changes", () => {
    const store = createHighlightStore();
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    store.set("a");
    store.set("a");
    store.set(null);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    store.set("b");
    expect(listener).toHaveBeenCalledTimes(2);
    expect(store.get()).toBe("b");
  });

  it("re-renders only the cards going on or off, not every card", () => {
    const store = createHighlightStore();
    const renders: Record<string, number> = {};
    function Card({ id, store: s }: { id: string; store: HighlightStore }) {
      const on = useHighlight(s, (hovered) => hovered === id);
      return <Profiler id={id} onRender={() => (renders[id] = (renders[id] ?? 0) + 1)}><p data-on={on}>{id}</p></Profiler>;
    }
    const ids = ["a", "b", "c", "d"];
    const { container } = render(<>{ids.map((id) => <Card key={id} id={id} store={store} />)}</>);
    const counts = () => ids.map((id) => renders[id]);
    expect(counts()).toEqual([1, 1, 1, 1]);
    act(() => store.set("b"));
    expect(counts()).toEqual([1, 2, 1, 1]);
    act(() => store.set("c"));
    expect(counts()).toEqual([1, 3, 2, 1]);
    act(() => store.set(null));
    expect(counts()).toEqual([1, 3, 3, 1]);
    expect([...container.querySelectorAll("p")].map((p) => p.dataset.on)).toEqual(["false", "false", "false", "false"]);
  });
});

describe("the map view's project headings (performance audit PERF-11)", () => {
  const listing = (id: string, projectId?: string) => ({ id, projectId }) as Pick<Property, "id" | "projectId">;
  const listings = [listing("1", "p1"), listing("2", "p2"), listing("3", "p1"), listing("4"), listing("5", "p3"), listing("6", "p2")];
  const mapItems = [{ type: "project", projectId: "p1" }, { type: "listing" }, { type: "project", projectId: "p2" }, { type: "cluster" }];

  it("heads the same cards as the old per-card check", () => {
    // The old rule, run for every card on every render.
    const old = new Set(listings.filter((p, i) => p.projectId && mapItems.some((item) => item.type === "project" && item.projectId === p.projectId) && listings.findIndex((item) => item.projectId === p.projectId) === i).map((p) => p.id));
    expect(projectHeadIds(listings, mapItems)).toEqual(old);
    expect(projectHeadIds(listings, mapItems)).toEqual(new Set(["1", "2"]));
  });

  it("heads nothing when the map shows no project pins", () => {
    expect(projectHeadIds(listings, [{ type: "listing" }])).toEqual(new Set());
  });
});
