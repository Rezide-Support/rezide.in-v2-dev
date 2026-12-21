import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSectionPager } from "./section-pager";

/** A section whose top edge sits at `top()` px from the viewport, counting how often it is measured. */
function section(top: () => number) {
  const el = document.createElement("section");
  const measure = vi.fn(() => ({ top: top() }) as DOMRect);
  el.getBoundingClientRect = measure;
  return { el, measure };
}

describe("useSectionPager's current section (PERF-28)", () => {
  let frames: FrameRequestCallback[] = [];
  const runFrame = () => act(() => frames.splice(0).forEach(cb => cb(0)));

  beforeEach(() => {
    frames = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.stubGlobal("innerHeight", 1000);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("measures the sections once per frame, however many scroll events arrive", () => {
    let scrolled = 0;
    const first = section(() => 0 - scrolled);
    const second = section(() => 1000 - scrolled);
    const { result } = renderHook(() => useSectionPager(2));
    act(() => {
      result.current.register(0)(first.el);
      result.current.register(1)(second.el);
    });
    first.measure.mockClear();

    scrolled = 700; // the second section's top is now above the 40% line
    act(() => {
      for (let i = 0; i < 10; i++) window.dispatchEvent(new Event("scroll"));
    });
    expect(first.measure).not.toHaveBeenCalled(); // nothing measured until the frame
    expect(frames).toHaveLength(1);

    runFrame();
    expect(first.measure).toHaveBeenCalledTimes(1);
    expect(result.current.active).toBe(1);
  });

  it("cancels a pending measurement when it unmounts", () => {
    const { unmount } = renderHook(() => useSectionPager(1));
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    unmount();
    expect(cancelAnimationFrame).toHaveBeenCalled();
  });
});
