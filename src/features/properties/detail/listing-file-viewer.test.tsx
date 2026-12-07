import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ListingBrochureLink, ListingComparisonPdfButton, ListingFileViewer } from "./listing-file-viewer";

const mocks = vi.hoisted(() => ({ status: "authenticated", openSignIn: vi.fn(), getFile: vi.fn() }));
vi.mock("@/stores/session", () => ({ useSession: () => ({ status: mocks.status }) }));
vi.mock("@/features/auth/sign-in-modal", () => ({ useOpenSignIn: () => mocks.openSignIn, SignInModal: () => null }));
vi.mock("@/services/public-listing-files", async importOriginal => ({ ...await importOriginal<typeof import("@/services/public-listing-files")>(), getPublicListingFile: mocks.getFile }));
const ids = ["6b0913fae4a76dcd824d2185", "6b06dda4020601f5a2e9bffb"];
it("opens project comparisons in their own same-site tab", () => {
  render(<ListingComparisonPdfButton kind="project-comparison" ids={ids} />);
  expect(screen.getByRole("link")).toHaveAttribute("href", `/compare/projects/${ids.join(",")}`);
  expect(screen.getByRole("link")).toHaveAttribute("target", "_blank");
});
beforeEach(() => { mocks.status = "authenticated"; mocks.openSignIn.mockReset(); mocks.getFile.mockReset(); });

it("opens the login popup for guests rather than a file tab", async () => {
  mocks.status = "unauthenticated";
  render(<ListingComparisonPdfButton ids={ids} />);
  await userEvent.click(screen.getByRole("button", { name: "Compare in PDF" }));
  expect(mocks.openSignIn).toHaveBeenCalledOnce();
  expect(screen.queryByRole("link")).toBeNull();
});

it("downloads listing comparisons directly without opening a viewer", async () => {
  mocks.getFile.mockResolvedValue({ viewUrl: "https://api.rezide.in/view", downloadUrl: "https://api.rezide.in/download", fileName: "comparison.pdf" });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.href).toBe("https://api.rezide.in/download");
    expect(this.target).toBe("");
  });
  render(<ListingComparisonPdfButton ids={ids} />);
  await userEvent.click(screen.getByRole("button", { name: "Compare in PDF" }));
  await waitFor(() => expect(click).toHaveBeenCalledOnce());
  expect(mocks.getFile).toHaveBeenCalledWith("listing-comparison", ids, expect.any(AbortSignal));
  expect(screen.queryByRole("link")).toBeNull();
  click.mockRestore();
});

it("downloads listing brochures directly from the returned download URL", async () => {
  mocks.getFile.mockResolvedValue({ viewUrl: "https://api.rezide.in/view", downloadUrl: "https://api.rezide.in/brochure-download", fileName: "brochure.pdf" });
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.href).toBe("https://api.rezide.in/brochure-download");
    expect(this.download).toBe("brochure.pdf");
  });
  render(<ListingBrochureLink listingId={ids[0]}>Brochure</ListingBrochureLink>);
  await userEvent.click(screen.getByRole("button", { name: "Brochure" }));
  await waitFor(() => expect(click).toHaveBeenCalledOnce());
  expect(mocks.getFile).toHaveBeenCalledWith("listing-brochure", [ids[0]], expect.any(AbortSignal));
  click.mockRestore();
});

it("keeps an icon-only brochure button enabled and shows a faded icon while preparing", async () => {
  let resolveFile!: (file: { viewUrl: null; downloadUrl: string; fileName: string }) => void;
  mocks.getFile.mockReturnValue(new Promise(resolve => { resolveFile = resolve; }));
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  render(
    <ListingBrochureLink listingId={ids[0]} iconOnly aria-label="Download brochure">
      <span data-testid="pdf-icon">PDF</span>
    </ListingBrochureLink>,
  );
  const button = screen.getByRole("button", { name: "Download brochure" });
  await userEvent.click(button);

  expect(button).toBeEnabled();
  expect(screen.queryByText("Preparing…")).not.toBeInTheDocument();
  expect(screen.getByTestId("pdf-icon").parentElement).toHaveClass("opacity-40");
  await act(async () => {
    resolveFile({ viewUrl: null, downloadUrl: "https://api.rezide.in/brochure-download", fileName: "brochure.pdf" });
  });
  await waitFor(() => expect(click).toHaveBeenCalledOnce());
  click.mockRestore();
});

it("does not request a public file before frontend login", () => {
  mocks.status = "unauthenticated";
  render(<ListingFileViewer kind="listing-brochure" ids={[ids[0]]} />);
  expect(mocks.getFile).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
});

it("embeds the returned view URL and uses the exact download URL", async () => {
  mocks.getFile.mockResolvedValue({ viewUrl: "https://api.rezide.in/view?v=42", downloadUrl: "https://api.rezide.in/download?v=42", fileName: "Comparison" });
  const { unmount } = render(<ListingFileViewer kind="listing-comparison" ids={ids} />);
  await waitFor(() => expect(screen.getByTitle("Comparison")).toHaveAttribute("src", "https://api.rezide.in/view?v=42"));
  expect(screen.getByRole("link", { name: "Download PDF" })).toHaveAttribute("href", "https://api.rezide.in/download?v=42");
  const signal = mocks.getFile.mock.calls[0][2];
  unmount();
  expect(signal.aborted).toBe(true);
});
