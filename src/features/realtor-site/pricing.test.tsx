// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SplitFaqSection } from "./faq-list";
import { HOME_FAQS, pricingFaqs } from "./faqs";
import { realtorLlmsText } from "./llms";
import { CLASSIC_FALLBACK, classicPrices } from "./plan-prices";
import { Pricing } from "./pricing";
import { COMPARE_SECTIONS } from "./pricing-content";

afterEach(cleanup);
const hrefs = (name: string) => screen.getAllByRole("link", { name }).map((a) => a.getAttribute("href")!);
const params = (href: string) => Object.fromEntries(new URL(href).searchParams);
/** The texts on show: the hidden half of each monthly/yearly pair is left out. */
const shown = (el: Element) => {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll(".invisible").forEach((x) => x.remove());
  return copy.textContent!;
};
const card = () => shown(document.querySelector("[data-plan=classic]")!);
const table = () => shown(document.querySelector("#compare")!);

describe("pricing page", () => {
  it("changes every price and Classic link with one switch", () => {
    render(<Pricing prices={CLASSIC_FALLBACK} />);
    expect(card()).toContain("Billed every month. GST extra.");
    expect(table()).toContain("₹2,500");
    expect(hrefs("Get Classic").map(params)).toEqual([{ plan: "classic" }, { plan: "classic" }]);

    const switches = screen.getAllByRole("button", { name: "Yearly, save 20%" });
    expect(switches).toHaveLength(3);
    fireEvent.click(switches[1]);
    expect(switches.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "true", "true"]);
    expect(card()).toContain("₹24,000 per user, billed once a year. GST extra.");
    expect(card()).toContain("You save ₹6,000 per user every year");
    expect(card()).toContain("Was ₹2,500₹2,000");
    expect(table()).toContain("₹2,000");
    expect(table()).not.toContain("₹2,500");
    expect(hrefs("Get Classic").map(params)).toEqual([{ plan: "classic", cycle: "yearly" }, { plan: "classic", cycle: "yearly" }]);
    expect(hrefs("Start free").map(params)).toEqual([{ plan: "free" }, { plan: "free" }]);
    expect(hrefs("Contact sales")).toEqual(["/realtors/contact-sales", "/realtors/contact-sales"]);
  });

  it("goes to yearly from the card and leaves the keyboard on the switch", () => {
    render(<Pricing prices={CLASSIC_FALLBACK} />);
    fireEvent.click(screen.getByRole("button", { name: "Pay yearly, save ₹6,000 per user a year" }));
    expect(card()).toContain("₹2,000");
    expect(document.activeElement).toBe(screen.getAllByRole("button", { name: "Yearly, save 20%" })[0]);
  });

  it("works its yearly figures out from the live prices", () => {
    render(<Pricing prices={classicPrices({ code: "classic", seat_inr: 3000, yearly: { seat_inr_per_month: 2700, percent_off: 10 } })} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Yearly, save 10%" })[0]);
    expect(card()).toContain("₹32,400 per user, billed once a year");
    expect(card()).toContain("You save ₹3,600 per user every year");
  });

  it("offers no yearly choice when billing doesn't sell it", () => {
    render(<Pricing prices={classicPrices({ code: "classic", seat_inr: 2500 })} />);
    expect(screen.queryByRole("button", { name: /yearly/i })).toBeNull();
  });

  it("lists every row in a real table whose sections open and close", () => {
    render(<Pricing prices={CLASSIC_FALLBACK} />);
    expect(screen.getAllByRole("table").map((t) => t.getAttribute("aria-label"))).toEqual(COMPARE_SECTIONS.map((s) => s.title));
    const row = screen.getByRole("row", { name: /^My Day: visits and meetings/ });
    expect(within(row).getAllByRole("cell").map((c) => c.textContent)).toEqual(["Not included", "Included", "Included"]);
  });

  it.each([["phone", false, 2], ["desktop", true, 6]] as const)("opens and closes sections on a %s", (_, wide, openAtFirst) => {
    vi.spyOn(window, "matchMedia").mockImplementation((media) => ({ matches: wide, media, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    render(<Pricing prices={CLASSIC_FALLBACK} />);
    const buttons = COMPARE_SECTIONS.map((s) => screen.getByRole("button", { name: s.title }));
    expect(buttons.filter((b) => b.getAttribute("aria-expanded") === "true")).toHaveLength(openAtFirst);
    const last = buttons.at(-1)!;
    const panel = document.getElementById(last.getAttribute("aria-controls")!)!;
    if (!wide) fireEvent.click(last);
    expect(last.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(last);
    expect(last.getAttribute("aria-expanded")).toBe("false");
    expect(panel.className).toBe("hidden");
  });

  it("speaks of AI tokens, in llms.txt too", () => {
    const faqs = pricingFaqs(CLASSIC_FALLBACK);
    expect(faqs.flat().join(" ")).not.toMatch(/credits|million/i);
    expect(faqs[1][1]).toContain("10 lakh one-time AI tokens");
    expect(faqs[1][1]).toContain("50 lakh AI tokens per user every month");
    expect(realtorLlmsText(CLASSIC_FALLBACK, [])).toContain(faqs[1][1]);
    expect(HOME_FAQS.find(([q]) => q === faqs[1][0])![1]).toContain("1 million one-time AI credits");
  });

  it("opens the first question only", () => {
    const html = renderToStaticMarkup(<SplitFaqSection items={pricingFaqs(CLASSIC_FALLBACK)} title="Pricing questions" />);
    expect(html.match(/<details[^>]* open/g)).toHaveLength(1);
    // A shared group would let the loading copy of the page close it.
    expect(html).not.toContain("name=");
    expect(html.indexOf(" open")).toBeLessThan(html.indexOf("How much does Rezide cost?"));
  });
});
