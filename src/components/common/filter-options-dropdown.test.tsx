import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FilterOptionsDropdown } from "./filter-options-dropdown";

const options = Array.from({ length: 25 }, (_, i) => ({ value: String(i), label: `Option ${i + 1}` }));
describe("filter options dropdown", () => {
  it("defers options until open, reveals ten per scroll, and searches the full list", async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    render(<FilterOptionsDropdown label="Locality" options={options} selected={[]} onToggle={vi.fn()} onOpenChange={open} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(open).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Locality" }));
    expect(open).toHaveBeenLastCalledWith(true);
    expect(screen.getAllByRole("checkbox")).toHaveLength(10);
    const list = screen.getByRole("group", { name: "Locality options" });
    Object.defineProperties(list, { scrollHeight: { configurable: true, value: 440 }, clientHeight: { configurable: true, value: 240 }, scrollTop: { configurable: true, value: 200 } });
    fireEvent.scroll(list);
    expect(screen.getAllByRole("checkbox")).toHaveLength(20);
    fireEvent.scroll(list);
    expect(screen.getAllByRole("checkbox")).toHaveLength(25);
    await user.type(screen.getByRole("searchbox"), "Option 25");
    expect(screen.getAllByRole("checkbox")).toHaveLength(1);
    expect(screen.getByRole("checkbox", { name: "Option 25" })).toBeInTheDocument();
  });
  it("retains selection on reopening and supports keyboard selection", async () => {
    const user = userEvent.setup();
    const toggle = vi.fn();
    render(<FilterOptionsDropdown label="BHK" options={options} selected={["0"]} onToggle={toggle} />);
    await user.click(screen.getByRole("button", { name: "BHK" }));
    const chosen = screen.getByRole("checkbox", { name: "Option 1" });
    expect(chosen).toHaveAttribute("aria-checked", "true");
    chosen.focus();
    await user.keyboard(" ");
    expect(toggle).toHaveBeenCalledWith("0");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "BHK" }));
    expect(screen.getByRole("checkbox", { name: "Option 1" })).toHaveAttribute("aria-checked", "true");
  });
});
