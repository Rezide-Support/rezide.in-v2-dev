import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ComparePdfButton } from "./project-compare";

const toastError = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { error: toastError, success: vi.fn() } }));

const IDS = ["67062a821e5dda414ae40794", "674176386c318caffefe1a6c"];

describe("Compare in PDF (rezide.in's project comparison report)", () => {
  let click: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    URL.createObjectURL = vi.fn(() => "blob:report");
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    toastError.mockReset();
  });

  it("asks the backend for the compared projects' report and downloads it", async () => {
    const user = userEvent.setup();
    let finish!: (r: Response) => void;
    const fetchMock = vi.fn(() => new Promise<Response>((resolve) => (finish = resolve)));
    vi.stubGlobal("fetch", fetchMock);
    render(<ComparePdfButton projectIds={IDS} />);

    await user.click(screen.getByRole("button", { name: "Compare in PDF" }));
    expect(screen.getByRole("button", { name: "Downloading..." })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledWith("/v1/admin/Inventory/project/download-comparison-report-pdf", expect.objectContaining({ method: "POST", body: JSON.stringify({ projectIds: IDS }) }));

    finish(new Response(new Blob(["%PDF"], { type: "application/pdf" })));
    expect(await screen.findByRole("button", { name: "Compare in PDF" })).toBeEnabled();
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe("Rezide Comparison Report.pdf");
    expect(toastError).not.toHaveBeenCalled();
  });

  it("says so when the report can't be made", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 500 })));
    render(<ComparePdfButton projectIds={IDS} />);
    await user.click(screen.getByRole("button", { name: "Compare in PDF" }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("The comparison report couldn't be downloaded. Please try again."));
    expect(click).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Compare in PDF" })).toBeEnabled();
  });
});
