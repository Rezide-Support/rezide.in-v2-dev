import { describe, expect, it } from "vitest";
import { PROJECTS } from "@/mocks/fixtures/projects";
import { PROPERTIES } from "@/mocks/fixtures/properties";
import { localitiesFor } from "@/lib/constants";
import { defaultPropertyCriteria, parsePropertyCriteria, serializePropertyCriteria } from "./criteria";
import { groupByLocality, groupByProject } from "./grouped-views";
import { groupProperties, matchesProperty, unitTypeCounts } from "./match";

const mumbaiHomes = PROPERTIES.filter((p) => matchesProperty(p, defaultPropertyCriteria()));
const byLocality = groupProperties(PROPERTIES, defaultPropertyCriteria(), "locality");
const byProject = groupProperties(PROPERTIES, defaultPropertyCriteria(), "project");

describe("grouped result views", () => {
  it("counts listings per locality from the dataset", () => {
    const groups = groupByLocality(localitiesFor("Mumbai"), byLocality, "homes");
    expect(groups.map((g) => g.name)).toEqual(localitiesFor("Mumbai"));
    expect(groups.reduce((n, g) => n + g.count, 0)).toBe(mumbaiHomes.length);
  });

  it("puts projects with listings first and computes their price range", () => {
    const projects = PROJECTS.filter((p) => p.city === "Mumbai");
    const groups = groupByProject(projects, byProject);
    expect(groups).toHaveLength(projects.length);
    const counts = groups.map((g) => g.count);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    const lodha = groups.find((g) => g.project.id === "lodha-park")!;
    expect(lodha.count).toBeGreaterThan(0);
    expect(lodha.min).toBeLessThanOrEqual(lodha.max!);
  });

  it("counts each unit type as if it were the only one chosen, other filters kept (PERF-01)", () => {
    const c = defaultPropertyCriteria({ bhk: ["2 BHK"], unitTypes: ["Apartment"] });
    const counts = unitTypeCounts(PROPERTIES, c);
    const types = new Set(mumbaiHomes.map((p) => p.unitType).filter(Boolean));
    expect(Object.keys(counts).length).toBeGreaterThan(0);
    for (const type of types) {
      const n = PROPERTIES.filter((p) => matchesProperty(p, { ...c, unitTypes: [type] })).length;
      expect(counts[type] ?? 0).toBe(n);
    }
    // Every counted listing is in exactly one unit type.
    const all = Object.values(counts).reduce((a, b) => a + b, 0);
    expect(all).toBe(PROPERTIES.filter((p) => !!p.unitType && matchesProperty(p, { ...c, unitTypes: [] })).length);
  });

  it("counts the sale filter's three renamed unit types under the names listings use", () => {
    const home = mumbaiHomes[0];
    const listings = [{ ...home, id: "h1", unitType: "Independent House" }, { ...home, id: "h2", unitType: "Penthouse" }, { ...home, id: "h3", unitType: "Row House" }];
    const c = defaultPropertyCriteria({ city: home.city, intent: home.intent, category: home.category });
    expect(unitTypeCounts(listings, c, ["Independent Houses", "Pent House", "Row/Town House", "Villa"])).toEqual({
      "Independent Houses": 1, "Independent House": 1, "Pent House": 1, Penthouse: 1, "Row/Town House": 1, "Row House": 1,
    });
  });

  it("round-trips the grouped views and project drill-down through the URL", () => {
    const c = defaultPropertyCriteria({ view: "proj", projects: ["lodha-park"] });
    expect(serializePropertyCriteria(c).toString()).toBe("city=Mumbai&intent=buy&type=homes&project=lodha-park&view=proj");
    expect(parsePropertyCriteria(serializePropertyCriteria(c))).toEqual(c);
    expect(parsePropertyCriteria(new URLSearchParams("view=loc")).view).toBe("loc");
  });
});
