import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const countPropertyListings = vi.hoisted(() => vi.fn());
vi.mock("./properties", () => ({ countPropertyListings }));

import { defaultProjectCriteria, defaultPropertyCriteria } from "@/features/search/criteria";
import { api } from "@/lib/api/client";
import { projectIdsMatching, projectIdsWithListings } from "./suggestion-checks";

const HARMONY = { id: "671f42b7496daf75576c1ea0", name: "Hubtown Harmony" };
const CELESTE = { id: "671f2afc496daf75575cc4f8", name: "Hubtown Celeste" };

describe("projectIdsMatching", () => {
  let mock: MockAdapter;
  beforeEach(() => {
    mock = new MockAdapter(api);
  });
  afterEach(() => {
    mock.restore();
  });

  it("keeps only the suggested projects the tab's status search finds, in one request", async () => {
    mock.onPost("/Inventory/project/filter/new").reply(200, { data: [{ _id: CELESTE.id }, { _id: "aaaaaaaaaaaaaaaaaaaaaaaa" }] });
    const ids = await projectIdsMatching(defaultProjectCriteria({ city: "Mumbai", status: ["uc"] }), [HARMONY, CELESTE]);
    expect(ids).toEqual([CELESTE.id]);
    expect(mock.history.post).toHaveLength(1);
    const body = JSON.parse(mock.history.post[0].data);
    expect(body).toMatchObject({ city: ["Mumbai"], project_age: ["Under Construction"], project_names_localities_subRegions: ["Hubtown Harmony", "Hubtown Celeste"], page: 1 });
  });

  it("matches names as written (the backend reads them as a regular expression)", async () => {
    mock.onPost("/Inventory/project/filter/new").reply(200, { data: [] });
    await projectIdsMatching(defaultProjectCriteria({ city: "Pune", status: ["rtm"] }), [{ id: HARMONY.id, name: "Kumar (Phase 1)+" }]);
    expect(JSON.parse(mock.history.post[0].data).project_names_localities_subRegions).toEqual(["Kumar \\(Phase 1\\)\\+"]);
  });

  it("asks nothing for suggestions without a backend id", async () => {
    await expect(projectIdsMatching(defaultProjectCriteria({ status: ["nl"] }), [{ id: "", name: "Nameless" }])).resolves.toEqual([]);
    expect(mock.history.post).toHaveLength(0);
  });
});

describe("projectIdsWithListings", () => {
  beforeEach(() => {
    countPropertyListings.mockReset();
  });

  it("keeps projects with listings for the tab's filters; a failed count keeps its project", async () => {
    countPropertyListings.mockImplementation(async (c: { q: string }) => {
      if (c.q === "Ekta Maplewood") return 1;
      if (c.q === "Down") throw new Error("down");
      return 0;
    });
    const criteria = defaultPropertyCriteria({ city: "Mumbai", intent: "rent", q: "Worli", page: 3 });
    const ids = await projectIdsWithListings(criteria, [HARMONY, { id: "b", name: "Ekta Maplewood" }, { id: "c", name: "Down" }]);
    expect(ids).toEqual(["b", "c"]);
    // Each project is counted on its own, with the search's other filters.
    expect(countPropertyListings).toHaveBeenCalledWith(expect.objectContaining({ intent: "rent", q: "Hubtown Harmony", page: 1 }));
  });
});
