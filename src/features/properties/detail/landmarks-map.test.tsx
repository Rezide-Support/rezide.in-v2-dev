import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LandmarksMap } from "./landmarks-map";

const google = vi.hoisted(() => ({ load: vi.fn(() => new Promise<never>(() => undefined)) }));
vi.mock("@/lib/google-maps", () => ({ loadGoogleMaps: google.load, RED_PIN: {} }));

describe("the project page's landmark map (performance audit PERF-15)", () => {
  const original = globalThis.IntersectionObserver;
  let reveal: (() => void) | undefined;
  beforeEach(() => {
    google.load.mockClear();
    reveal = undefined;
    globalThis.IntersectionObserver = class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe() {
        reveal = () => this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      }
      disconnect() {}
      unobserve() {}
      takeRecords() { return []; }
      root = null; rootMargin = ""; thresholds = [];
    } as unknown as typeof IntersectionObserver;
  });
  afterEach(() => {
    globalThis.IntersectionObserver = original;
  });

  it("loads Google Maps only once the map is about to be seen", () => {
    render(<LandmarksMap center={[19.07, 72.87]} landmarks={[]} />);
    expect(screen.getByRole("region", { name: "Map of nearby landmarks" })).toBeInTheDocument();
    expect(google.load).not.toHaveBeenCalled();
    act(() => reveal?.());
    expect(google.load).toHaveBeenCalledOnce();
  });

  it("loads at once where the browser can't tell (no IntersectionObserver)", () => {
    globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver;
    render(<LandmarksMap center={[19.07, 72.87]} landmarks={[]} />);
    expect(google.load).toHaveBeenCalledOnce();
  });
});
