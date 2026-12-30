import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { defaultProjectCriteria, parseProjectCriteria } from "@/features/search/criteria";
import { ProjectFilterDrawer, countDrawerFilters, drawerChips } from "./project-filter-drawer";

describe("project Filters drawer (rezide.in's Project Filters)", () => {
  it("offers rezide.in's sections, drafts the choices and applies them on Show", async () => {
    const user = userEvent.setup();
    const update = vi.fn();
    const onApply = vi.fn();
    const onOpenChange = vi.fn();
    render(<ProjectFilterDrawer open onOpenChange={onOpenChange} criteria={defaultProjectCriteria({ bhk: ["2 BHK"] })} update={update} total={12} pending={false} onApply={onApply} />);
    for (const legend of ["Project type", "Unit type", "BHK", "Area range (250 - 10000 sq. ft)", "Project with Video / VR"]) {
      expect(screen.getByText(legend)).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: "BHK" })).toBeNull();
    expect(screen.getByRole("button", { name: "2 BHK" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "3 BHK" }));
    expect(update).toHaveBeenLastCalledWith({ bhk: ["2 BHK", "3 BHK"] });
    await user.click(screen.getByRole("button", { name: "Standalone" }));
    expect(update).toHaveBeenLastCalledWith({ projectTypes: ["650c6732a3021fab1835c045"] });
    await user.click(screen.getByRole("button", { name: "Minimum area" }));
    await user.click(screen.getByRole("radio", { name: "1000 sq. ft" }));
    expect(update).toHaveBeenLastCalledWith({ areaMin: 1000 });
    expect(onApply).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Show 12 projects" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("matches mixed-case filters once and preserves the API spelling", async () => {
    const criteria = parseProjectCriteria(new URLSearchParams("ptype=gAtEd+NO+Amenities&unit=INDEPENDENT+fLoOr&unit=Independent+floor&bhk=2+bhK&with=vr+TOUR"));
    expect(criteria.unitTypes).toEqual(["Independent floor"]);
    expect(criteria.projectTypes).toEqual(["65320fb5d47054bedb0a9c28"]);
    const labels = ["Gated No Amenities", "Independent Floor", "2 BHK", "VR Tour"];
    expect(drawerChips(criteria).map((chip) => chip.label)).toEqual(labels);
    const update = vi.fn();
    render(<ProjectFilterDrawer open onOpenChange={vi.fn()} criteria={criteria} update={update} total={1} pending={false} onApply={vi.fn()} />);
    for (const name of labels) expect(screen.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    await userEvent.setup().click(screen.getByRole("button", { name: "Independent Floor" }));
    expect(update).toHaveBeenCalledWith({ unitTypes: [] });
  });

  it("names and counts the chosen filters", () => {
    const c = defaultProjectCriteria({ projectTypes: ["650c671ba3021fab1835c038"], media: ["VR Tour"], areaMin: 500 });
    expect(drawerChips(c).map((chip) => chip.label)).toEqual(["Gated Amenities", "VR Tour", "Above 500 sq. ft"]);
    expect(countDrawerFilters(c)).toBe(3);
  });
});
