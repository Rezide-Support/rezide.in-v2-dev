import { describe, expect, it } from "vitest";
import { capPageSizeIn, capPageSizeInUrl, MAX_PAGE_SIZE } from "./page-size";

describe("page size cap", () => {
  it("is 100", () => expect(MAX_PAGE_SIZE).toBe(100));

  it("clamps pageSize and limit in params and bodies, leaving everything else alone", () => {
    expect(capPageSizeIn({ page: 2, pageSize: 2500, city: ["x"] })).toEqual({ page: 2, pageSize: 100, city: ["x"] });
    expect(capPageSizeIn({ pageSize: "5000" })).toEqual({ pageSize: "100" });
    expect(capPageSizeIn({ limit: 5000 })).toEqual({ limit: 100 });
    expect(capPageSizeIn({ pageSize: 50 })).toEqual({ pageSize: 50 });
    const untouched = { q: 1 };
    expect(capPageSizeIn(untouched)).toBe(untouched);
    expect(capPageSizeIn(undefined)).toBeUndefined();
    expect(capPageSizeIn([1, 2])).toEqual([1, 2]);
  });

  it("clamps query strings only when a value is over the cap", () => {
    expect(capPageSizeInUrl("/Repository/Locality/filter?page=1&pageSize=2500")).toBe("/Repository/Locality/filter?page=1&pageSize=100");
    expect(capPageSizeInUrl("https://h/x?limit=5000#f")).toBe("https://h/x?limit=100#f");
    expect(capPageSizeInUrl("/brokers/filter/web?searchParams=a%20b&page=1&pageSize=1")).toBe("/brokers/filter/web?searchParams=a%20b&page=1&pageSize=1");
    expect(capPageSizeInUrl("/x/y")).toBe("/x/y");
  });
});
