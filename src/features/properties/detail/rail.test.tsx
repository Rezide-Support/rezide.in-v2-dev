import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Rail } from "./rail";

const glide = vi.hoisted(() => vi.fn((el: HTMLElement, left: number) => { el.scrollLeft = left; return () => {}; }));
vi.mock("@/lib/smooth-scroll", () => ({ glideScroll: glide }));

const VIEW = 1000;
const GAP = 16;

/** Lays the track out as a browser would: `perRow` cards fill the viewport, `GAP` px apart. */
function layout(count: number, perRow: number) {
  render(
    <Rail label="Similar projects">
      {Array.from({ length: count }, (_, i) => <p key={i}>Card {i}</p>)}
    </Rail>,
  );
  const track = screen.getByRole("list", { name: "Similar projects" });
  const width = (VIEW - GAP * (perRow - 1)) / perRow;
  track.style.columnGap = `${GAP}px`;
  let scrolled = 0; // jsdom has no layout, so it drops scrollLeft writes.
  Object.defineProperty(track, "scrollLeft", { get: () => scrolled, set: (v: number) => { scrolled = v; } });
  Object.defineProperty(track, "clientWidth", { value: VIEW });
  Object.defineProperty(track, "scrollWidth", { value: count * width + (count - 1) * GAP });
  Array.from(track.children).forEach((li, i) => {
    Object.defineProperty(li, "offsetLeft", { value: i * (width + GAP) });
    Object.defineProperty(li, "offsetWidth", { value: width });
  });
  fireEvent.scroll(track); // re-measure the arrows' state with the sizes above
  const go = (name: "Next" | "Previous") => {
    fireEvent.click(screen.getByRole("button", { name: `${name}: Similar projects` }));
    fireEvent.scroll(track);
    return track.scrollLeft;
  };
  return { go };
}

describe("Rail arrows", () => {
  it("pages one full-width card back and forth (Similar / Nearby projects)", () => {
    const { go } = layout(4, 1);
    expect(go("Next")).toBe(VIEW + GAP);
    expect(go("Next")).toBe(2 * (VIEW + GAP));
    expect(go("Previous")).toBe(VIEW + GAP);
    expect(go("Previous")).toBe(0);
  });

  it("goes back the whole row that Next moved forward", () => {
    const { go } = layout(9, 3);
    const row = VIEW + GAP;
    expect(go("Next")).toBeCloseTo(row);
    expect(go("Next")).toBeCloseTo(2 * row);
    expect(go("Previous")).toBeCloseTo(row);
    expect(go("Previous")).toBeCloseTo(0);
  });

  it("disables Previous at the start and Next at the end", () => {
    const { go } = layout(2, 1);
    expect(screen.getByRole("button", { name: "Previous: Similar projects" })).toBeDisabled();
    go("Next");
    expect(screen.getByRole("button", { name: "Previous: Similar projects" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next: Similar projects" })).toBeDisabled();
  });
});
