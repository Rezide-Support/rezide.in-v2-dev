import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { DirectoryToolbar } from "./directory-toolbar";

describe("DirectoryToolbar", () => {
  it("clears only the typed text from the search box, never the applied search", async () => {
    const setSearch = vi.fn();
    const searchFor = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <DirectoryToolbar city="Mumbai" intent="buy" category="homes" view="proj" search="Kal" setSearch={setSearch} searchFor={searchFor} filterCount={0} openFilters={vi.fn()} changeView={vi.fn()} changeIntent={vi.fn()} changeCategory={vi.fn()} />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(setSearch).toHaveBeenCalledWith("");
    expect(searchFor).not.toHaveBeenCalled();
  });
});
