import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { api } from "@/lib/api/client";
import { fetchShortlistIds, getActivity, recordView, setShortlisted, toActivityItems } from "@/services/activity";

/* The Rezide backend's activity endpoints, answered by a test double. Shapes follow rezide.in's use of them. */

const USER = { id: "u1", phone: "9820012345" };
const listing = (id: string, purpose = "sale") => ({ _id: id, commercial_details: { property_purpose: purpose, property_price: 1000 } });

describe("toActivityItems", () => {
  it("lists newest first, once per listing, by the day in India", () => {
    const items = toActivityItems([
      { listing: listing("a"), timestamp: "2026-11-01T10:00:00Z" },
      { listing: listing("b"), timestamp: "2026-11-02T19:00:00Z" },
      { listing: listing("a"), timestamp: "2026-11-03T10:00:00Z" },
    ]);
    expect(items.map((i) => [i.kind === "property" ? i.propertyId : i.projectId, i.date])).toEqual([
      ["a", "2026-11-03"],
      // 19:00 UTC is already the next day in India.
      ["b", "2026-11-03"],
    ]);
  });

  it("leaves out project rows, removed listings and undated rows", () => {
    expect(toActivityItems([{ listing: null, timestamp: "2026-11-01T10:00:00Z" }, { timestamp: "2026-11-01T10:00:00Z" }, { listing: listing("a") }])).toEqual([]);
  });

  it("never carries a withheld price", () => {
    const hidden = { ...listing("a"), commercial_details: { property_purpose: "sale", property_price: 5000, priceHide: true } };
    const [item] = toActivityItems([{ listing: hidden, timestamp: "2026-11-01T10:00:00Z" }]);
    expect(item.kind).toBe("property");
    if (item.kind !== "property") throw new Error("Expected property activity.");
    expect(item.property.price).toBe(0);
    expect(JSON.stringify(item)).not.toContain("5000");
  });

  it("maps project activity into project items", () => {
    const [item] = toActivityItems([{
      type: "project",
      project: { _id: "p1", project_name: "Project One", developer_name: "Developer", city: "Mumbai", locality: "Worli" },
      timestamp: "2026-11-01T10:00:00Z",
    }]);
    expect(item).toMatchObject({ kind: "project", projectId: "p1", date: "2026-11-01", project: { name: "Project One" } });
  });
});

describe("activity endpoints", () => {
  let backend: MockAdapter;
  beforeEach(() => {
    backend = new MockAdapter(api);
  });
  afterEach(() => backend.restore());

  it("reads viewed and shortlisted rows by user", async () => {
    const row = { listing: listing("a"), timestamp: "2026-11-01T10:00:00Z" };
    for (const type of ["sale", "rent", "project"]) {
      backend.onGet("/user/statistic/last/visit/u1", { params: { type, page: 1, pageSize: 24 } }).reply(200, { result: { visits: type === "sale" ? [row] : [] } });
      backend.onGet("/shortlist/user/statistic/u1", { params: { type, page: 1, pageSize: 24 } }).reply(200, { result: { shortlist: type === "sale" ? [row] : [] } });
    }

    await expect(getActivity("viewed", USER)).resolves.toMatchObject([{ kind: "property", propertyId: "a" }]);
    await expect(getActivity("shortlisted", USER)).resolves.toMatchObject([{ kind: "property", propertyId: "a" }]);
  });

  it("requests and returns project activity separately", async () => {
    backend.onGet("/user/statistic/last/visit/u1", { params: { type: "sale", page: 1, pageSize: 24 } }).reply(200, { result: { visits: [] } });
    backend.onGet("/user/statistic/last/visit/u1", { params: { type: "rent", page: 1, pageSize: 24 } }).reply(200, { result: { visits: [] } });
    backend.onGet("/user/statistic/last/visit/u1", { params: { type: "project", page: 1, pageSize: 24 } }).reply(200, {
      result: { visits: [{
        type: "project",
        project: { _id: "p1", project_name: "Project One", developer_name: "Developer", city: "Mumbai", locality: "Worli" },
        timestamp: "2026-11-01T10:00:00Z",
      }] },
    });

    await expect(getActivity("viewed", USER)).resolves.toMatchObject([{ kind: "project", projectId: "p1" }]);
  });

  it("loads a project by id when a project activity row is not populated", async () => {
    const projectId = "507f1f77bcf86cd799439012";
    for (const type of ["sale", "rent"]) {
      backend.onGet("/user/statistic/last/visit/u1", { params: { type, page: 1, pageSize: 24 } }).reply(200, { result: { visits: [] } });
    }
    backend.onGet("/user/statistic/last/visit/u1", { params: { type: "project", page: 1, pageSize: 24 } }).reply(200, {
      result: { visits: [{ type: "project", listing_id: projectId, timestamp: "2026-11-01T10:00:00Z" }] },
    });
    backend.onPost("/Inventory/project/filter/new").reply(200, {
      data: [{ _id: projectId, project_name: "Project One", developer_name: "Developer", city: "Mumbai", locality: "Worli" }],
    });

    await expect(getActivity("viewed", USER)).resolves.toMatchObject([{ kind: "project", projectId, project: { name: "Project One" } }]);
  });

  it("loads every unpopulated project of a tab in one batched lookup (FE-10)", async () => {
    const [p1, p2] = ["507f1f77bcf86cd799439012", "507f1f77bcf86cd799439013"];
    for (const type of ["sale", "rent"]) {
      backend.onGet("/user/statistic/last/visit/u1", { params: { type, page: 1, pageSize: 24 } }).reply(200, { result: { visits: [] } });
    }
    backend.onGet("/user/statistic/last/visit/u1", { params: { type: "project", page: 1, pageSize: 24 } }).reply(200, {
      result: { visits: [
        { type: "project", listing_id: p1, timestamp: "2026-11-02T10:00:00Z" },
        { type: "project", listing_id: p2, timestamp: "2026-11-01T10:00:00Z" },
      ] },
    });
    backend.onPost("/Inventory/project/filter/new").reply(200, {
      data: [
        { _id: p1, project_name: "Project One", developer_name: "Developer", city: "Mumbai", locality: "Worli" },
        { _id: p2, project_name: "Project Two", developer_name: "Developer", city: "Mumbai", locality: "Juhu" },
      ],
    });

    await expect(getActivity("viewed", USER)).resolves.toMatchObject([
      { kind: "project", projectId: p1, project: { name: "Project One" } },
      { kind: "project", projectId: p2, project: { name: "Project Two" } },
    ]);
    const lookups = backend.history.post.filter((r) => r.url === "/Inventory/project/filter/new" && JSON.parse(r.data).ids?.length);
    expect(lookups).toHaveLength(1);
    expect(JSON.parse(lookups[0].data).ids).toEqual([p1, p2]);
  });

  it.each([
    ["viewed", "/user/statistic/last/visit/u1", "visits"],
    ["shortlisted", "/shortlist/user/statistic/u1", "shortlist"],
  ] as const)("loads the %s tab's properties and projects at the same time (PERF-87)", async (tab, url, field) => {
    const propertyId = "507f1f77bcf86cd799439021";
    const projectId = "507f1f77bcf86cd799439022";
    const bareId = "507f1f77bcf86cd799439023";
    const rows: Record<string, object[]> = {
      sale: [{ listing: { ...listing(propertyId), listing_details: { bhk: bareId } }, timestamp: "2026-11-01T10:00:00Z" }],
      rent: [],
      project: [{ type: "project", listing_id: projectId, timestamp: "2026-11-02T10:00:00Z" }],
    };
    backend.onGet(url).reply((config) => [200, { result: { [field]: rows[config.params.type] } }]);
    // The listings answer only once the projects were asked for (or after a second, if they never are).
    let projectsAsked = () => {};
    const asked = new Promise<boolean>((resolve) => {
      projectsAsked = () => resolve(true);
    });
    let together = false;
    backend.onPost("/Inventory/listing/ids").reply(async () => {
      together = await Promise.race([asked, new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1000))]);
      return [200, { data: [listing(propertyId)] }];
    });
    backend.onPost("/Inventory/project/filter/new").reply((config) => {
      if (JSON.parse(config.data).ids?.includes(projectId)) projectsAsked();
      return [200, { data: [{ _id: projectId, project_name: "Project One", developer_name: "Developer", city: "Mumbai", locality: "Worli" }] }];
    });

    // Newest first, whichever part finished first.
    await expect(getActivity(tab, USER)).resolves.toMatchObject([{ kind: "project", projectId }, { kind: "property", propertyId }]);
    expect(together).toBe(true);
  });

  it("loads a tab's listings a few at a time, not all at once (FE-10)", async () => {
    // Real 24-character backend ids: the lookup skips anything else.
    const ids = Array.from({ length: 20 }, (_, i) => i.toString(16).padStart(24, "a"));
    backend.onGet("/share/listing/user/shared").reply(200, {
      data: ids.map((id, i) => ({ listing_id: { _id: id }, createdAt: `2026-11-${String(i + 1).padStart(2, "0")}T10:00:00Z` })),
    });
    let inFlight = 0;
    let peak = 0;
    backend.onGet(/\/inventory\/Listing\/[a-f\d]{24}$/).reply((config) => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      const id = String(config.url).split("/").pop()!;
      return new Promise((resolve) => setTimeout(() => {
        inFlight--;
        resolve([200, listing(id)]);
      }, 5));
    });

    await expect(getActivity("shared", USER)).resolves.toHaveLength(20);
    expect(peak).toBeLessThanOrEqual(6);
  });

  it("reads shared and rejected rows by phone, and skips a listing that can't be loaded", async () => {
    const A = "a".repeat(24);
    const GONE = "b".repeat(24);
    backend.onGet("/share/listing/user/shared", { params: { mobile_no: "919820012345" } }).reply(200, {
      data: [
        { listing_id: { _id: A }, createdAt: "2026-11-01T10:00:00Z" },
        { listing_id: { _id: GONE }, createdAt: "2026-11-02T10:00:00Z" },
      ],
    });
    backend.onGet("/share/listing/user/shared", { params: { mobile_no: "919820012345", status: "reject" } }).reply(200, { data: [] });
    backend.onGet(`/inventory/Listing/${A}`).reply(200, listing(A));
    backend.onGet(`/inventory/Listing/${GONE}`).reply(404);

    await expect(getActivity("shared", USER)).resolves.toMatchObject([{ propertyId: A, date: "2026-11-01" }]);
    await expect(getActivity("rejected", USER)).resolves.toEqual([]);
    await expect(getActivity("shared", { id: "u1" })).resolves.toEqual([]);
  });

  it("reads which listings are shortlisted", async () => {
    backend.onGet("/shortlist/user/statistic/u1").reply(200, { result: { shortlist: [{ listing_id: "a" }, { project_id: { _id: "p" } }] } });
    await expect(fetchShortlistIds("u1")).resolves.toEqual(["a", "p"]);
  });

  it("adds and removes with the listing's type, as rezide.in does", async () => {
    backend.onPost("/shortlist/user/statistic/u1").reply(200, { status: "success" });
    await setShortlisted("u1", "a", "buy", true);
    await setShortlisted("u1", "a", "rent", false);
    expect(backend.history.post.map((r) => r.params)).toEqual([
      { listing_id: "a", action: "add", type: "sale" },
      { listing_id: "a", action: "remove", type: "rent" },
    ]);
  });

  it("fails when the backend answers without updating the shortlist", async () => {
    backend.onPost("/shortlist/user/statistic/u1").reply(200, { status: "failed" });
    await expect(setShortlisted("u1", "a", "buy", true)).rejects.toThrow();
  });

  it("records a view with the listing's type", async () => {
    backend.onPost("/user/statistic/last/visit/u1").reply(200, {});
    await recordView("u1", "a", "rent");
    await recordView("u1", "p", "project");
    expect(backend.history.post[0].params).toEqual({ listing_id: "a", type: "rent" });
    expect(backend.history.post[1].params).toEqual({ listing_id: "p", type: "project" });
  });
});
