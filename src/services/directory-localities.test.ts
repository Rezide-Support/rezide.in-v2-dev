import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { api } from "@/lib/api/client";
import { localityPath } from "@/lib/locality-url";
import { searchLocalityDirectory } from "@/services/directory-localities";

const ID = "65310013e577f28d600a13a5";

describe("locality directory cards (incident review FE-12)", () => {
  let backend: MockAdapter;
  beforeEach(() => {
    backend = new MockAdapter(api);
  });
  afterEach(() => backend.restore());

  it("link straight to the locality's SEO URL, the one the old-URL redirect would send them to", async () => {
    backend.onPost("/Repository/Locality/filter").reply(200, {
      result_count: 1,
      data: [{ _id: ID, general_information: { locality_name: "Indiraji Nagar", sub_region: { name: "Juhu" }, city: { name: "Mumbai" } } }],
    });
    const { data } = await searchLocalityDirectory({ regions: null, sub_regions: null, searchQuery: null }, 1, 12);
    expect(localityPath(data[0])).toBe(`/locality/indiraji-nagar-juhu-mumbai-${ID}`);
  });

  it("falls back to the bare id when the row names nothing", async () => {
    backend.onPost("/Repository/Locality/filter").reply(200, { result_count: 1, data: [{ _id: ID, general_information: {} }] });
    const { data } = await searchLocalityDirectory({ regions: null, sub_regions: null, searchQuery: null }, 1, 12);
    expect(localityPath(data[0])).toBe(`/locality/${ID}`);
  });
});
