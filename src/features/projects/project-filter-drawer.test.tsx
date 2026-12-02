import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { defaultProjectCriteria } from "@/features/search/criteria";
import { ProjectFilterDrawer, countDrawerFilters, drawerChips } from "./project-filter-drawer";

describe("project Filters drawer (rezide.in's Project Filters)", () => {
  it("offers rezide.in's sections, drafts the choices and applies them on Show", async () => {
    const user = userEvent.setup();
    const update = vi.fn();
    const onApply = vi.fn();
    const onOpenChange = vi.fn();
    render(<ProjectFilterDrawer open onOpenChange={onOpenChange} criteria={defaultProjectCriteria({ bhk: ["2 BHK"] })} update={update} total={12} pending={false} onApply={onApply} />);
    for (const legend of ["Project type", "Unit type", "BHK", "Area range (250 - 10,000 sq. ft)", "Project with Video / VR"]) {
      expect(screen.getByText(legend)).toBeInTheDocument();
    }
    await user.click(screen.getByRole("button", { name: "BHK" }));
    await user.click(screen.getByRole("checkbox", { name: "3 BHK" }));
    await user.keyboard("{Escape}");
    expect(update).toHaveBeenLastCalledWith({ bhk: ["2 BHK", "3 BHK"] });
    await user.click(screen.getByRole("button", { name: "Project type" }));
    await user.click(screen.getByRole("checkbox", { name: "Standalone" }));
    await user.keyboard("{Escape}");
    expect(update).toHaveBeenLastCalledWith({ projectTypes: ["650c6732a3021fab1835c045"] });
    await user.click(screen.getByRole("button", { name: "Minimum area" }));
    await user.click(screen.getByRole("checkbox", { name: "1,000 sq. ft" }));
    expect(update).toHaveBeenLastCalledWith({ areaMin: 1000 });
    expect(onApply).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Show 12 projects" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("names and counts the chosen filters", () => {
    const c = defaultProjectCriteria({ projectTypes: ["650c671ba3021fab1835c038"], media: ["VR Tour"], areaMin: 500 });
    expect(drawerChips(c).map((chip) => chip.label)).toEqual(["Gated amenities", "VR Tour", "Above 500 sq. ft"]);
    expect(countDrawerFilters(c)).toBe(3);
  });
});
