import { fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SectionPager } from "./section-pager";

describe("About section navigation", () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(800);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1200);
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(800);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it("prerenders both About sections without initializing Swiper", () => {
    const html = renderToString(
      <SectionPager labels={["Intro", "Team"]}><section>Intro</section><section>Team</section></SectionPager>,
    );
    expect(html).toContain("Intro");
    expect(html).toContain("Team");
    expect(html).not.toContain("swiper-wrapper");
  });

  function mount() {
    render(<SectionPager labels={["Intro", "Team"]}><section>Intro</section><section>Team</section></SectionPager>);
    return screen.getByText("Intro");
  }

  it("ignores horizontal wheels and advances one slide on vertical scroll", () => {
    const intro = mount();
    fireEvent.wheel(intro, { deltaX: 100, deltaY: 1 });
    expect(screen.getByLabelText("Go to Intro")).toHaveAttribute("aria-current", "true");
    fireEvent.wheel(intro, { deltaY: 100 });
    expect(screen.getByLabelText("Go to Team")).toHaveAttribute("aria-current", "true");
  });

  it("navigates directly with the section dots", () => {
    mount();
    fireEvent.click(screen.getByLabelText("Go to Team"));
    expect(screen.getByLabelText("Go to Team")).toHaveAttribute("aria-current", "true");
  });

  it("allows scrolling inside a tall section before a swipe at its bottom", () => {
    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(1200);
    const intro = mount();
    fireEvent.wheel(intro, { deltaY: 100 });
    expect(screen.getByLabelText("Go to Intro")).toHaveAttribute("aria-current", "true");
    intro.parentElement!.scrollTop = 400;
    fireEvent.touchStart(intro, { touches: [{ clientX: 60, clientY: 400 }], targetTouches: [{ pageX: 60, pageY: 400, identifier: 1 }] });
    fireEvent.touchEnd(intro, { changedTouches: [{ clientX: 60, clientY: 200 }] });
    expect(screen.getByLabelText("Go to Team")).toHaveAttribute("aria-current", "true");
  });
});
