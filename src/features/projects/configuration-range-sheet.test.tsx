import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ProjectConfiguration } from "@/types/models";
import { ConfigurationRangeSheet } from "./configuration-range-sheet";

// Oberoi 360 West's ranges, as the backend sends them.
const ROWS: ProjectConfiguration[] = [
  { bhk: "4 BHK", areaMin: 3281, areaMax: 4705, saleMin: 562482259, saleMax: 806607445, salePsf: 196432, rentMin: 1820991, rentMax: 1820991, rentPsf: 555 },
  { bhk: "5+ BHK", areaMin: 5397, areaMax: 8036, saleMin: 925241313, saleMax: 1377661515 },
];

const cells = (table: HTMLElement) =>
  within(table).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell").map((c) => Array.from(c.querySelectorAll("p"), (p) => p.textContent)));

describe("ConfigurationRangeSheet (rezide.in's Price and Area Range)", () => {
  it("opens from the ⓘ with each configuration's area, sale range and rate", async () => {
    const user = userEvent.setup();
    render(<ConfigurationRangeSheet projectName="Oberoi 360 West" rows={ROWS} />);
    await user.click(screen.getByRole("button", { name: "Price and area range of Oberoi 360 West" }));

    const sheet = screen.getByRole("dialog", { name: "Price and Area Range" });
    expect(within(sheet).getByRole("tab", { name: "Sale Range" })).toHaveAttribute("aria-selected", "true");
    expect(cells(within(sheet).getByRole("table"))).toEqual([
      [["4 BHK", "3281 - 4705sq.ft"], ["Rs 56.25 Cr. - 80.66 Cr.", "Rs 1,96,000/- psf"]],
      [["5+ BHK", "5397 - 8036sq.ft"], ["Rs 92.52 Cr. - 137.77 Cr.", "-"]],
    ]);
  });

  it("switches to the rent ranges and rezide.in's yield line, with '-' where a configuration has no rent", async () => {
    const user = userEvent.setup();
    render(<ConfigurationRangeSheet projectName="Oberoi 360 West" rows={ROWS} />);
    await user.click(screen.getByRole("button", { name: /Price and area range/ }));
    const sheet = screen.getByRole("dialog");
    await user.click(within(sheet).getByRole("tab", { name: "Rent Range" }));

    expect(within(sheet).getByRole("columnheader", { name: "Rent Range" })).toBeInTheDocument();
    expect(cells(within(sheet).getByRole("table"))).toEqual([
      [["4 BHK", "3281 - 4705sq.ft"], ["Rs 18.21L - 18.21L", "Yield - -"]],
      [["5+ BHK", "5397 - 8036sq.ft"], ["-", "Yield - -"]],
    ]);
  });

  it("opens on Sale Range again after being closed", async () => {
    const user = userEvent.setup();
    render(<ConfigurationRangeSheet projectName="Oberoi 360 West" rows={ROWS} />);
    const trigger = screen.getByRole("button", { name: /Price and area range/ });
    await user.click(trigger);
    await user.click(within(screen.getByRole("dialog")).getByRole("tab", { name: "Rent Range" }));
    await user.keyboard("{Escape}");
    await user.click(trigger);
    expect(within(screen.getByRole("dialog")).getByRole("tab", { name: "Sale Range" })).toHaveAttribute("aria-selected", "true");
  });
});
