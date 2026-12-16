import { describe, expect, it } from "vitest";
import { defaultProjectCriteria, defaultPropertyCriteria, parseProjectCriteria, parsePropertyCriteria, serializeProjectCriteria, serializePropertyCriteria } from "./criteria";
import { matchesAnyTerm, matchesProject, matchesProperty } from "./match";
import { joinQueryTerms, MAX_QUERY_TERMS, queryTerms } from "./query-terms";
import { toListingFilters, toProperty } from "@/services/property-mapper";
import { toProjectFilters } from "@/services/project-mapper";

describe("queryTerms", () => {
  it("splits on commas, trims, and drops blanks and repeats (any letter case)", () => {
    expect(queryTerms(" Oberoi 360 West , ,DLF  The Westpark,oberoi 360 west")).toEqual(["Oberoi 360 West", "DLF The Westpark"]);
    expect(queryTerms("")).toEqual([]);
    expect(queryTerms(undefined)).toEqual([]);
  });

  it("keeps a single term as it was", () => {
    expect(queryTerms("Lodha")).toEqual(["Lodha"]);
    expect(joinQueryTerms(queryTerms("Lodha"))).toBe("Lodha");
  });

  it("bounds the number and length of terms", () => {
    expect(queryTerms(Array.from({ length: MAX_QUERY_TERMS + 20 }, (_, i) => `t${i}`).join(","))).toHaveLength(MAX_QUERY_TERMS);
    expect(queryTerms("x".repeat(150))[0]).toHaveLength(100);
  });
});

describe("List search terms in the URL", () => {
  it("reads several terms from searchQuery and writes them back the same way", () => {
    const criteria = parsePropertyCriteria(new URLSearchParams("city=Mumbai&intent=buy&type=homes&searchQuery=Oberoi+360+West,DLF+The+Westpark"));
    expect(criteria.q).toBe("Oberoi 360 West,DLF The Westpark");
    expect(serializePropertyCriteria(criteria).get("searchQuery")).toBe("Oberoi 360 West,DLF The Westpark");
  });

  it("still reads an older single-term link, from searchQuery or q", () => {
    expect(parsePropertyCriteria(new URLSearchParams("searchQuery=Lodha")).q).toBe("Lodha");
    expect(parsePropertyCriteria(new URLSearchParams("q=Lodha")).q).toBe("Lodha");
  });
});

describe("matching several terms", () => {
  it("matches when any term matches, and everything without terms", () => {
    expect(matchesAnyTerm("Oberoi,Westpark", ["DLF The Westpark", "Andheri West"])).toBe(true);
    expect(matchesAnyTerm("Oberoi,Lodha", ["DLF The Westpark"])).toBe(false);
    expect(matchesAnyTerm("", ["anything"])).toBe(true);
  });

  it("filters the city's listings (Map list, area sort, counts) by any term", () => {
    const listing = (projectName: string) => ({ ...toProperty({}), city: "Mumbai", intent: "buy" as const, category: "homes" as const, title: `Tower A, ${projectName}`, projectName });
    const criteria = defaultPropertyCriteria({ city: "Mumbai", q: "Oberoi 360 West,DLF The Westpark" });
    expect(matchesProperty(listing("DLF The Westpark"), criteria)).toBe(true);
    expect(matchesProperty(listing("Oberoi 360 West"), criteria)).toBe(true);
    expect(matchesProperty(listing("Lodha Acenza"), criteria)).toBe(false);
  });

  it("sends every term to the backend search", () => {
    expect(toListingFilters(defaultPropertyCriteria({ q: "Oberoi 360 West,DLF The Westpark", localities: ["Worli"] })).project_names_localities)
      .toEqual(["Oberoi 360 West", "DLF The Westpark", "Worli"]);
  });
});

describe("PROJECTS page search terms", () => {
  it("reads several terms from q and writes them back the same way; a single-term link still works", () => {
    const criteria = parseProjectCriteria(new URLSearchParams("city=Mumbai&q=Lodha,Oberoi"));
    expect(criteria.q).toBe("Lodha,Oberoi");
    expect(serializeProjectCriteria(criteria).get("q")).toBe("Lodha,Oberoi");
    expect(parseProjectCriteria(new URLSearchParams("q=Lodha")).q).toBe("Lodha");
  });

  it("sends every term to the backend search, and none without a search", () => {
    expect(toProjectFilters(defaultProjectCriteria({ q: "Lodha,Oberoi" })).project_names_localities_subRegions).toEqual(["Lodha", "Oberoi"]);
    expect(toProjectFilters(defaultProjectCriteria()).project_names_localities_subRegions).toEqual([]);
  });

  it("matches a project by any term", () => {
    const project = { city: "Mumbai", name: "Oberoi Splendor", developer: "Oberoi Realty", locality: "Andheri East" } as Parameters<typeof matchesProject>[0];
    expect(matchesProject(project, defaultProjectCriteria({ city: "Mumbai", q: "Lodha,Oberoi" }))).toBe(true);
    expect(matchesProject(project, defaultProjectCriteria({ city: "Mumbai", q: "Lodha,Godrej" }))).toBe(false);
  });
});
