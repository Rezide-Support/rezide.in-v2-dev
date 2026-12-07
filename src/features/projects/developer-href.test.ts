import { describe, expect, it } from "vitest";
import { projectSearchHref } from "@/features/search/criteria";
import { projectDeveloperHref } from "./developer-href";

describe("projectDeveloperHref (the project page's developer link)", () => {
  it("opens the developer's own page", () => {
    const p = { city: "Mumbai", developer: "Unimont Realty", developerProfile: { id: "658eaf4b07130a3f09bc3801", slug: "unimont-realty-mumbai", name: "Unimont Realty", headquarters: "Mumbai", description: "", cities: [] } };
    expect(projectDeveloperHref(p)).toBe("/developers/unimont-realty-mumbai-658eaf4b07130a3f09bc3801");
  });

  it("searches the developer's projects when the record doesn't say which developer it is", () => {
    expect(projectDeveloperHref({ city: "Mumbai", developer: "Unimont Realty" })).toBe(projectSearchHref({ city: "Mumbai", q: "Unimont Realty" }));
  });
});
