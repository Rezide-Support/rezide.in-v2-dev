import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProjectBrochureButton } from "./project-file-buttons";

const mocks = vi.hoisted(() => ({ status: "authenticated", signIn: vi.fn(), getFile: vi.fn() }));
vi.mock("@/stores/session", () => ({ useSession: () => ({ status: mocks.status }) }));
vi.mock("@/features/auth/sign-in-modal", () => ({ useOpenSignIn: () => mocks.signIn }));
vi.mock("@/services/public-listing-files", async original => ({ ...await original<typeof import("@/services/public-listing-files")>(), getPublicListingFile: mocks.getFile }));
const projectId = "6b0913fae4a76dcd824d2185";
beforeEach(() => { mocks.status = "authenticated"; mocks.signIn.mockReset(); mocks.getFile.mockReset(); });
afterEach(() => vi.restoreAllMocks());

it("hides brochures when the backend supplies no brochure ID", () => {
  render(<ProjectBrochureButton projectId={projectId} brochureId={null} />);
  expect(screen.queryByRole("button")).toBeNull();
  expect(mocks.getFile).not.toHaveBeenCalled();
});

it("asks guests to sign in without requesting a file", async () => {
  mocks.status = "unauthenticated";
  render(<ProjectBrochureButton projectId={projectId} brochureId="brochure" />);
  await userEvent.click(screen.getByRole("button", { name: "Brochure" }));
  expect(mocks.signIn).toHaveBeenCalledOnce();
  expect(mocks.getFile).not.toHaveBeenCalled();
});

it("requests the project ID and downloads the returned URL unchanged", async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  mocks.getFile.mockResolvedValue({ viewUrl: null, downloadUrl: "https://api.rezide.in/builder.pdf?v=42" });
  render(<ProjectBrochureButton projectId={projectId} brochureId="brochure" />);
  await userEvent.click(screen.getByRole("button", { name: "Brochure" }));
  await waitFor(() => expect(click).toHaveBeenCalledOnce());
  expect(click.mock.instances[0]).toHaveAttribute("href", "https://api.rezide.in/builder.pdf?v=42");
  expect(mocks.getFile).toHaveBeenCalledWith("project-brochure", [projectId], expect.any(AbortSignal));
});
