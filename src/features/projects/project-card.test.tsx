import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PROJECTS } from "@/mocks/fixtures/projects";
import type { Project } from "@/types/models";
import { logoSrc, ProjectCard } from "./project-card";

describe("logoSrc", () => {
  it("sends backend uploads through /api/files, which adds the image type", () => {
    expect(logoSrc("https://api.rezide.in/v1/admin/file/upload/721f61d29a93c1e11709e0bd01c4bcab")).toBe("/api/files/721f61d29a93c1e11709e0bd01c4bcab");
    expect(logoSrc("https://cdn.rezide.in/images/logo.png")).toBe("https://cdn.rezide.in/images/logo.png");
  });
});

// The Shortlist and Compare buttons send guests to sign in.
vi.mock("next/navigation", () => ({
  usePathname: () => "/projects/search",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

// jsdom has no layout, so Embla can't measure slides: a stand-in that steps one slide at a time (as media-gallery.test.tsx).
vi.mock("embla-carousel-react", async () => {
  const { useState, useCallback } = await import("react");
  return { default: function useMockEmbla() {
    const [api] = useState(() => {
      const events = new Map<string, Set<() => void>>();
      let selected = 0;
      const self = {
        count: 0,
        selectedScrollSnap: () => selected,
        canScrollPrev: () => selected > 0,
        canScrollNext: () => selected < self.count - 1,
        on: (event: string, callback: () => void) => { if (!events.has(event)) events.set(event, new Set()); events.get(event)!.add(callback); return self; },
        off: (event: string, callback: () => void) => { events.get(event)?.delete(callback); return self; },
        scrollTo: (index: number) => { selected = Math.max(0, Math.min(index, self.count - 1)); events.get("select")?.forEach(callback => callback()); },
        scrollPrev: () => self.scrollTo(selected - 1),
        scrollNext: () => self.scrollTo(selected + 1),
      };
      return self;
    });
    const ref = useCallback((node: HTMLElement | null) => { if (node) api.count = node.firstElementChild?.children.length ?? 0; }, [api]);
    return [ref, api];
  } };
});

const arbor = (over: Partial<Project> = {}): Project => ({
  ...PROJECTS[0],
  id: "6afbde57bc7b706a1f32495b",
  name: "Arbor Vista",
  configurations: "2 & 3 BHK",
  configurationPlans: [
    { bhk: "2 BHK", areaMin: 688, areaMax: 688, saleMin: 8200000, saleMax: 9200000 },
    { bhk: "3 BHK", areaMin: 811, areaMax: 1007, saleMin: 9202000, saleMax: 13700000, rentMin: 45000, rentMax: 60000 },
  ],
  ...over,
});

/** The Shortlist button reads the account's shortlist through TanStack Query, as under the app's Providers. */
const renderCard = (ui: ReactElement) =>
  render(ui, { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider> });

describe("project card: configurations Details (as rezide.in)", () => {
  it("opens the configurations table from DETAILS and closes it from HIDE DETAILS", async () => {
    const user = userEvent.setup();
    renderCard(<ProjectCard project={arbor()} />);
    expect(screen.getByText("2 & 3 BHK")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Details/ }));
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Config.", "Carpet Area", "Sale Range", "Rent Range"]);
    const rows = within(table).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell").map((c) => c.textContent));
    expect(rows).toEqual([
      ["2 BHK", "688 - 688", "₹82.00L - ₹92.00L", "-"],
      ["3 BHK", "811 - 1007", "₹92.02L - ₹1.37 Cr.", "Rs 45K - 60K"],
    ]);
    // The configuration text gives way to the table, as on rezide.in.
    expect(screen.queryByText("2 & 3 BHK")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Hide Details/ }));
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByText("2 & 3 BHK")).toBeInTheDocument();
  });

  it("also toggles from the Configurations chevron", async () => {
    const user = userEvent.setup();
    renderCard(<ProjectCard project={arbor()} />);
    const chevron = screen.getByRole("button", { name: "Show configuration details" });
    expect(chevron).toHaveAttribute("aria-expanded", "false");
    await user.click(chevron);
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hide configuration details" })).toHaveAttribute("aria-expanded", "true");
  });

  it("changes the photo with the arrows, up to 5 photos (as rezide.in)", async () => {
    const user = userEvent.setup();
    const images = ["/a.jpg", "/b.jpg", "/c.jpg", "/d.jpg", "/e.jpg", "/f.jpg"];
    renderCard(<ProjectCard project={arbor({ images })} />);
    const carousel = screen.getByRole("region", { name: "Arbor Vista" });
    const shown = () => within(carousel).getAllByRole("group", { hidden: true }).findIndex((slide) => slide.getAttribute("aria-hidden") === "false");
    expect(within(carousel).getAllByRole("group", { hidden: true })).toHaveLength(5);
    expect(screen.getByAltText("Arbor Vista, photo 1 of 5")).toBeInTheDocument();
    // As the old site: no going back from the first photo.
    expect(within(carousel).getByRole("button", { name: "Previous slide" })).toBeDisabled();
    await user.click(within(carousel).getByRole("button", { name: "Next slide" }));
    expect(shown()).toBe(1);
    await user.click(within(carousel).getByRole("button", { name: "Previous slide" }));
    expect(shown()).toBe(0);
    // On the last photo the next arrow is hidden instead of looping round.
    for (let i = 0; i < 4; i++) await user.click(within(carousel).getByRole("button", { name: "Next slide" }));
    expect(shown()).toBe(4);
    const next = within(carousel).getByRole("button", { name: "Next slide" });
    expect(next).toBeDisabled();
    expect(next).toHaveClass("disabled:invisible");
  });

  it("links every photo to the project", () => {
    renderCard(<ProjectCard project={arbor({ images: ["/a.jpg", "/b.jpg", "/c.jpg"] })} />);
    const carousel = screen.getByRole("region", { name: "Arbor Vista" });
    for (const link of within(carousel).getAllByRole("link", { hidden: true })) expect(link).toHaveAttribute("href", "/projects/6afbde57bc7b706a1f32495b");
  });

  it("shows rezide.in's footer: status, possession date, RERA tooltip, Brochure and Contact", async () => {
    const user = userEvent.setup();
    renderCard(<ProjectCard project={arbor({ status: "uc", possessionLabel: "Possession Dec 2027", reraIds: ["P51800012345", "P51800067890"], projectBrochureId: "6afbde57bc7b706a1f32495c" })} />);
    // Twice: the footer badge, and the phone-only line under the name (CSS shows one of them).
    expect(screen.getAllByText("Under Construction")).toHaveLength(2);
    expect(screen.getByText("Dec 2027")).toBeInTheDocument();
    expect(screen.queryByText("Possession Dec 2027")).not.toBeInTheDocument();
    await user.hover(screen.getByRole("button", { name: "RERA ids of Arbor Vista" }));
    expect((await screen.findAllByText("P51800012345, P51800067890")).length).toBeGreaterThan(0);
    expect(screen.getByText("Brochure")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Contact/ })).toBeInTheDocument();
  });

  it("shows rezide.in's phone status line under the name, with RERA ids on tap", async () => {
    const user = userEvent.setup();
    renderCard(<ProjectCard project={arbor({ status: "rtm", possessionLabel: "Completed Dec 2023", reraIds: ["P52100001234"] })} />);
    expect(screen.getByText("Completed: Dec '23")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show RERA ids of Arbor Vista" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("P52100001234");
  });

  it("hides RERA when the project has none", () => {
    renderCard(<ProjectCard project={arbor({ reraId: "NA", reraIds: [] })} />);
    expect(screen.queryByText("RERA")).not.toBeInTheDocument();
  });

  it("has rezide.in's Shortlist, Compare and Share buttons", () => {
    renderCard(<ProjectCard project={arbor()} />);
    expect(screen.getByRole("button", { name: /Shortlist Arbor Vista/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Compare Arbor Vista/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Share/i })).toBeInTheDocument();
  });

  it("opens rezide.in's 'Share this project' popup from the card's share icon", async () => {
    const user = userEvent.setup();
    renderCard(<ProjectCard project={arbor()} />);
    await user.click(screen.getByRole("button", { name: "Share Arbor Vista" }));
    expect(screen.getByRole("dialog", { name: "Share this project" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy Link" })).toBeInTheDocument();
  });

  it("offers neither when there are no configuration ranges", () => {
    renderCard(<ProjectCard project={arbor({ configurationPlans: undefined })} />);
    expect(screen.queryByRole("button", { name: /Details/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /configuration details/ })).not.toBeInTheDocument();
  });

  it("shows the project's rent range under its price (as rezide.in)", () => {
    renderCard(<ProjectCard project={arbor({ rentFrom: 1820991, rentTo: 2942333 })} />);
    expect(screen.getByText("Rent range")).toBeInTheDocument();
    // Phones: on the photo, beside the Sale Range.
    expect(screen.getByText("Rent Range")).toBeInTheDocument();
    expect(screen.getAllByText("₹18.21 L – ₹29.42 L")).toHaveLength(2);
  });

  it("uses project summary labels in the side panel and displays the supplied rates", () => {
    renderCard(<ProjectCard project={arbor({
      areaRangeLabel: "1,125 - 2,550 sqft.",
      saleRangeLabel: "3.95 Cr. - 11.47 Cr.",
      ratePerSqft: 44961,
      rentRangeLabel: "50K - 1.78L",
      rentalYield: 3.2,
    })} />);
    expect(screen.getByText("1125 - 2550 sqft.")).toBeInTheDocument();
    expect(screen.getByText("Sale range")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Project metrics" })).getByText("₹ 3.95 Cr. - 11.47 Cr.")).toBeInTheDocument();
    expect(screen.getByText("(Rs 45,000/- psf)")).toBeInTheDocument();
    expect(screen.getByText("(Rental Yield: 3.2%)")).toBeInTheDocument();
  });

  it.each([[43578, "43,600"], [43549.9, "43,500"]] as const)("formats PSF %s without intermediate rounding", (ratePerSqft, expected) => {
    renderCard(<ProjectCard project={arbor({ ratePerSqft, saleRangeLabel: "3.80 Cr. - 5.65 Cr." })} />);
    expect(screen.getByText(`(Rs ${expected}/- psf)`)).toBeInTheDocument();
  });

  it("hides PSF when the project has no rate", () => {
    renderCard(<ProjectCard project={arbor({ ratePerSqft: 0, saleRangeLabel: "3.80 Cr. - 5.65 Cr." })} />);
    expect(screen.queryByText(/psf/i)).not.toBeInTheDocument();
  });

  it("names the locality and sub-region under the name, or the city without one (as rezide.in)", () => {
    const { unmount } = renderCard(<ProjectCard project={arbor({ developer: "Lodha Group", locality: "Gundavali Gaonthan", subRegion: "Andheri East", city: "Mumbai" })} />);
    expect(screen.getByText(/· Gundavali Gaonthan, Andheri East/)).toBeInTheDocument();
    unmount();
    renderCard(<ProjectCard project={arbor({ developer: "Lodha Group", locality: "Andheri East", subRegion: "Andheri East", city: "Mumbai" })} />);
    expect(screen.getByText(/· Andheri East, Mumbai/)).toBeInTheDocument();
  });

  it("hides the rent range when the project has none (the backend sends 0)", () => {
    renderCard(<ProjectCard project={arbor({ rentFrom: undefined, rentTo: undefined })} />);
    expect(screen.queryByText("Rent range")).not.toBeInTheDocument();
    expect(screen.queryByText("Rent Range")).not.toBeInTheDocument();
  });
});
