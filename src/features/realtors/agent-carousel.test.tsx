import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { AgentCarousel } from "./profile-parts";

/* Each agent card has one picture, so the pictures drawn count the cards drawn. */
const drawn = vi.hoisted(() => ({ cards: 0 }));
vi.mock("next/image", () => ({
  default: ({ alt }: { alt: string }) => {
    drawn.cards++;
    return <span role="img" aria-label={alt} />;
  },
}));

type Agents = ComponentProps<typeof AgentCarousel>["agents"];
const AGENTS = Array.from({ length: 8 }, (_, i) => ({
  realtor: { id: `agent-${i}`, name: `Agent ${i}`, firm: "Firm", photo: "" },
  saleCount: 1,
  rentCount: 2,
})) as unknown as Agents;

/** The slider shows 500 px of a 2000 px row, so it can scroll from 0 to 1500. */
function renderSlider() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AgentCarousel id="others" heading="Other agents" agents={AGENTS} />
    </QueryClientProvider>,
  );
  const list = screen.getByRole("list", { name: /scroll sideways/ });
  Object.defineProperties(list, { clientWidth: { value: 500 }, scrollWidth: { value: 2000 } });
  const scrollTo = (left: number) => {
    list.scrollLeft = left;
    fireEvent.scroll(list);
  };
  scrollTo(0);
  const arrows = () => ({
    left: !screen.getByRole<HTMLButtonElement>("button", { name: "Previous other agents" }).disabled,
    right: !screen.getByRole<HTMLButtonElement>("button", { name: "More other agents" }).disabled,
  });
  return { scrollTo, arrows };
}

describe("AgentCarousel", () => {
  beforeEach(() => {
    drawn.cards = 0;
  });

  it("turns its arrows off at the start and at the end", () => {
    const { scrollTo, arrows } = renderSlider();
    expect(arrows()).toEqual({ left: false, right: true });
    scrollTo(700);
    expect(arrows()).toEqual({ left: true, right: true });
    scrollTo(1500);
    expect(arrows()).toEqual({ left: true, right: false });
    scrollTo(0);
    expect(arrows()).toEqual({ left: false, right: true });
  });

  it("doesn't redraw its cards while scrolling between the ends (PERF-74)", () => {
    const { scrollTo } = renderSlider();
    scrollTo(100);
    drawn.cards = 0;
    for (let left = 110; left <= 1400; left += 10) scrollTo(left);
    expect(drawn.cards).toBe(0);
  });
});
