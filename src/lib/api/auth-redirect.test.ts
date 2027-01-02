import { describe, expect, it } from "vitest";
import { pathAfterSignOut } from "./auth-redirect";

describe("pathAfterSignOut", () => {
  it("keeps the user on public pages", () => {
    for (const path of ["/", "/properties", "/projects/some-project", "/brokers/123", "/compare", "/accounting", "/dashboards"]) {
      expect(pathAfterSignOut(path)).toBeNull();
    }
  });

  it("sends the user home from private pages", () => {
    for (const path of ["/account", "/account/shortlisted", "/dashboard", "/dashboard/profile/form"]) {
      expect(pathAfterSignOut(path)).toBe("/");
    }
  });
});
