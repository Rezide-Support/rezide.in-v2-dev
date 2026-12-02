import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLeadingDebounce } from "./use-debounced-value";

describe("useLeadingDebounce (the filter dialogs' live count)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = () => renderHook(({ v }) => useLeadingDebounce(v, 150), { initialProps: { v: "a" } });

  it("passes a change after a quiet spell on at once", () => {
    const { result, rerender } = setup();
    act(() => vi.advanceTimersByTime(1000));
    rerender({ v: "b" });
    act(() => vi.advanceTimersByTime(0));
    expect(result.current).toBe("b");
  });

  it("passes a quick run of changes on once it pauses, skipping the middle ones", () => {
    const { result, rerender } = setup();
    act(() => vi.advanceTimersByTime(1000));
    const seen: string[] = [];
    for (const v of ["b", "c", "d"]) {
      rerender({ v });
      act(() => vi.advanceTimersByTime(50));
      seen.push(result.current);
    }
    // "b" went at once; "c" was skipped; "d" waits for the pause.
    expect(seen).toEqual(["b", "b", "b"]);
    act(() => vi.advanceTimersByTime(150));
    expect(result.current).toBe("d");
  });
});
