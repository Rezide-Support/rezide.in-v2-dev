import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import MockAdapter from "axios-mock-adapter";
import { Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { useSessionStore } from "@/stores/session";
import { AuthCard } from "./auth-card";
import { AuthScreen } from "./auth-screen";

const nav = vi.hoisted(() => ({ replace: vi.fn(), query: "" }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/login",
  useSearchParams: () => new URLSearchParams(nav.query),
  useRouter: () => ({ push: vi.fn(), replace: nav.replace, prefetch: vi.fn() }),
}));

it.each(["signin", "signup"] as const)("hides the account type toggle on %s even with the Realtor URL parameter", (mode) => {
  nav.query = "role=realtor";
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthScreen mode={mode} />
      </QueryClientProvider>,
    );
    expect(screen.queryByRole("radiogroup", { name: "Account type" })).not.toBeInTheDocument();
  } finally {
    nav.query = "";
  }
});

/** The login page as Next keeps it: hidden in an Activity, not unmounted, when the visitor moves on. */
function LoginPage({ visible }: { visible: boolean }) {
  return (
    <Activity mode={visible ? "visible" : "hidden"}>
      <AuthCard mode="signin" />
    </Activity>
  );
}

describe("login card kept by Next between visits (cacheComponents)", () => {
  let backend: MockAdapter;
  beforeEach(() => {
    backend = new MockAdapter(api);
    nav.replace.mockReset();
    useSessionStore.setState({ session: null });
  });
  afterEach(() => backend.restore());

  const renderPage = () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const page = render(
      <QueryClientProvider client={client}>
        <LoginPage visible />
      </QueryClientProvider>,
    );
    const show = (visible: boolean) =>
      act(() =>
        page.rerender(
          <QueryClientProvider client={client}>
            <LoginPage visible={visible} />
          </QueryClientProvider>,
        ),
      );
    return show;
  };

  const toOtpStep = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByPlaceholderText("10-digit mobile number"), "9820012345");
    await user.click(screen.getByRole("button", { name: "Send OTP" }));
    expect(await screen.findByText(/Sent to/)).toBeInTheDocument();
  };

  it("opens on the sign-in form after signing in, signing out and coming back, not on “Signed in”", async () => {
    backend.onGet(/\/user\/user\/login\/otp\/mobile\/919820012345/).reply(200, {});
    backend.onGet(/\/user\/user\/login\/user\/1234/).reply(200, { data: { _id: "u1", firstname: "Asha", phone: "919820012345" } });
    const user = userEvent.setup();
    const show = renderPage();
    await toOtpStep(user);
    await user.type(screen.getByRole("textbox", { name: /digit code/ }), "1234");
    expect(await screen.findByText(/Signed in\. Taking you to/)).toBeInTheDocument();
    expect(backend.history.get.filter((r) => r.url?.includes("/login/user/"))).toHaveLength(1);

    // Off to the account page (the login page is hidden), sign out, then the account icon brings it back.
    await show(false);
    act(() => useSessionStore.getState().signOut());
    await show(true);

    expect(screen.queryByText(/Signed in\. Taking you to/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("10-digit mobile number")).toHaveValue("");
  });

  it("verifies a pasted OTP and retries only after the user completes a corrected code", async () => {
    backend.onGet(/\/user\/user\/login\/otp\/mobile\/919820012345/).reply(200, {});
    backend.onGet(/\/user\/user\/login\/user\/1234/).reply(400, { message: "Invalid OTP" });
    backend.onGet(/\/user\/user\/login\/user\/1235/).reply(200, { data: { _id: "u1", firstname: "Asha", phone: "919820012345" } });
    const user = userEvent.setup();
    renderPage();
    await toOtpStep(user);
    await user.click(screen.getByRole("textbox", { name: /digit code/ }));
    await user.paste("1234");
    await waitFor(() => expect(screen.getByRole("textbox", { name: /digit code/ })).toHaveAttribute("aria-invalid", "true"));
    await user.keyboard("{Backspace}");
    expect(backend.history.get.filter((r) => r.url?.includes("/login/user/"))).toHaveLength(1);
    await user.keyboard("5");
    expect(await screen.findByText(/Signed in\. Taking you to/)).toBeInTheDocument();
    expect(backend.history.get.filter((r) => r.url?.includes("/login/user/"))).toHaveLength(2);
  });

  it("keeps a sign-in still in progress when the visitor steps away and back", async () => {
    backend.onGet(/\/user\/user\/login\/otp\/mobile\/919820012345/).reply(200, {});
    const user = userEvent.setup();
    const show = renderPage();
    await toOtpStep(user);
    await show(false);
    await show(true);
    await waitFor(() => expect(screen.getByText(/Sent to/)).toBeVisible());
  });
});
