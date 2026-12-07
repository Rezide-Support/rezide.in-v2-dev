import { describe, expect, it } from "vitest";
import { projectPlace } from "./project-place";

describe("projectPlace (rezide.in's locality line)", () => {
  it("shows the locality and its sub-region", () => {
    expect(projectPlace({ locality: "Momin Nagar", subRegion: "Jogeshwari West", city: "Mumbai" })).toBe("Momin Nagar, Jogeshwari West");
  });

  it("falls back to the city without a sub-region, or when it repeats the locality", () => {
    expect(projectPlace({ locality: "Momin Nagar", city: "Mumbai" })).toBe("Momin Nagar, Mumbai");
    expect(projectPlace({ locality: "Worli", subRegion: "Worli", city: "Mumbai" })).toBe("Worli, Mumbai");
  });
});
