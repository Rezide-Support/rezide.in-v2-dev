import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ProjectTransactions } from "./project-transactions";

vi.mock("@/stores/session", () => ({ useSession: () => ({ status: "authenticated" }) }));
vi.mock("@/lib/queries", () => ({ transactionQueries: { recent: () => ({}) } }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: { items: [
    { id: "1", areaSqft: 1341, areaLabel: "Usable Carpet" },
    { id: "2", areaSqft: 1269 },
  ] } }),
}));

it("shows the supplied area type for sale and rent without inventing missing labels", () => {
  render(<ProjectTransactions projectId="1" name="Ariana" path="/projects/ariana" />);
  for (const tab of ["Sale", "Rent"]) {
    fireEvent.click(screen.getByText(tab));
    expect(screen.getByText("1341 (Usable Carpet)")).toBeVisible();
    expect(screen.getByText("1269")).toBeVisible();
  }
});
