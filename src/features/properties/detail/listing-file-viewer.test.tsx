import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ListingComparisonPdfButton, ListingFileViewer } from "./listing-file-viewer";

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

it("opens a same-site comparison viewer in a new tab", () => {
  render(<ListingComparisonPdfButton ids={ids} />);
  expect(screen.getByRole("link")).toHaveAttribute("href", `/compare/listings/${ids.join(",")}`);
  expect(screen.getByRole("link")).toHaveAttribute("target", "_blank");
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
