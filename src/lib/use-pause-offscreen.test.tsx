import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { usePauseOffscreen } from "./use-pause-offscreen";

function Hero() {
  const ref = useRef<HTMLElement>(null);
  usePauseOffscreen(ref);
  return <section ref={ref} data-testid="hero" />;
}

describe("usePauseOffscreen (PERF-27)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("marks the hero only while it is scrolled out of view", () => {
    let report: (visible: boolean) => void = () => {};
    const disconnect = vi.fn();
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(cb: IntersectionObserverCallback) {
          report = (visible) => cb([{ isIntersecting: visible } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
        }
        observe() {}
        disconnect = disconnect;
      },
    );
    const { getByTestId, unmount } = render(<Hero />);
    const hero = getByTestId("hero");
    expect(hero.hasAttribute("data-offscreen")).toBe(false); // runs as before until told otherwise

    act(() => report(false));
    expect(hero.hasAttribute("data-offscreen")).toBe(true);
    act(() => report(true));
    expect(hero.hasAttribute("data-offscreen")).toBe(false);

    act(() => report(false));
    unmount();
    expect(disconnect).toHaveBeenCalled();
    expect(hero.hasAttribute("data-offscreen")).toBe(false);
  });

  it("never pauses where IntersectionObserver is missing", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const { getByTestId } = render(<Hero />);
    expect(getByTestId("hero").hasAttribute("data-offscreen")).toBe(false);
  });
});
