import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSessionStore } from "@/stores/session";
import type { Session } from "@/types/models";
import { AccountMenu } from "./account-menu";

const nav = vi.hoisted(() => ({ pathname: "/dashboard/my-searches/viewed", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: nav.push, replace: vi.fn(), prefetch: vi.fn() }),
}));

const session = {
  user: { id: "u1", firstName: "Vijay", lastName: "Bhatt", phone: "+919876543210", role: "seeker" },
  expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
} as unknown as Session;

const open = async () => {
  render(<AccountMenu session={session} />);
  await userEvent.click(screen.getByRole("button", { name: "Your account: Vijay Bhatt" }));
  return screen.findByRole("menu");
};
const links = (menu: HTMLElement) =>
  within(menu).getAllByRole("menuitem").map((item) => [item.textContent, item.getAttribute("href")]);

describe("header account menu", () => {
  beforeEach(() => {
    nav.pathname = "/dashboard/my-searches/viewed";
    nav.push.mockReset();
  });

  it("opens from the initials with the seeker pages, Profile, Settings and Logout", async () => {
    const menu = await open();
    expect(within(menu).getByText("Vijay Bhatt")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitemradio", { name: "Home Seeker" })).toHaveAttribute("aria-checked", "true");
    expect(links(menu)).toEqual([
      ["Viewed", "/dashboard/my-searches/viewed"],
      ["Shared", "/dashboard/my-searches/recommended"],
      ["Shortlisted", "/dashboard/my-searches/shortlisted"],
      ["Visits", "/dashboard/my-searches/visits"],
      ["Offers", "/dashboard/my-searches/offers"],
      ["Rejected", "/dashboard/my-searches/rejected"],
      ["Profile", "/dashboard/profile"],
      ["Settings", "/dashboard/settings"],
      ["Logout", null],
    ]);
    expect(within(menu).getByRole("menuitem", { name: "Viewed" })).toHaveAttribute("aria-current", "page");
  });

  it("switches to the owner pages and stays open", async () => {
    const menu = await open();
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: "Home Owner" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(within(menu).getByRole("menuitemradio", { name: "Home Owner" })).toHaveAttribute("aria-checked", "true");
    expect(links(menu)).toEqual([
      ["Visits", "/dashboard/my-listings/my-visits"],
      ["Offers", "/dashboard/my-listings/my-offers"],
      ["Profile", "/dashboard/profile"],
      ["Settings", "/dashboard/settings"],
      ["Logout", null],
    ]);
  });

  it("opens on the owner view on an owner page", async () => {
    nav.pathname = "/dashboard/my-listings/my-offers";
    const menu = await open();
    expect(within(menu).getByRole("menuitemradio", { name: "Home Owner" })).toHaveAttribute("aria-checked", "true");
    expect(within(menu).getByRole("menuitem", { name: "Offers" })).toHaveAttribute("aria-current", "page");
  });

  it("signs out and stays on a public page from Logout", async () => {
    const signOut = vi.fn();
    const original = useSessionStore.getState().signOut;
    const path = nav.pathname;
    useSessionStore.setState({ signOut });
    nav.pathname = "/properties";
    try {
      const menu = await open();
      await userEvent.click(within(menu).getByRole("menuitem", { name: "Logout" }));
      expect(signOut).toHaveBeenCalledOnce();
      expect(nav.push).not.toHaveBeenCalled();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    } finally {
      useSessionStore.setState({ signOut: original });
      nav.pathname = path;
    }
  });

  it("signs out and goes home from Logout on a private page", async () => {
    const signOut = vi.fn();
    const original = useSessionStore.getState().signOut;
    useSessionStore.setState({ signOut });
    try {
      const menu = await open();
      await userEvent.click(within(menu).getByRole("menuitem", { name: "Logout" }));
      expect(signOut).toHaveBeenCalledOnce();
      expect(nav.push).toHaveBeenCalledWith("/");
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    } finally {
      useSessionStore.setState({ signOut: original });
    }
  });
});
