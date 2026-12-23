import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@/types/models";

const clearPrivateQueries = vi.hoisted(() => vi.fn());
vi.mock("@/lib/query-client", () => ({ clearPrivateQueries }));
const logout = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/services/auth", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/services/auth")>()), logout }));

const { useSessionStore } = await import("./session");

const KEY = "rezide-demo-session";
const session = (id: string): Session => ({
  user: { id, firstName: "Test", lastName: "User", email: `${id}@example.com`, phone: "9876543210", role: "seeker" },
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
});
/** What another tab's store writes to localStorage. */
const stored = (s: Session | null) => JSON.stringify({ state: { session: s }, version: 2 });

/** Another tab changes the shared login: localStorage changes, and the browser tells this tab. */
function otherTab(newValue: string | null) {
  if (newValue === null) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, newValue);
  window.dispatchEvent(new StorageEvent("storage", { key: KEY, newValue, storageArea: localStorage }));
}
const settled = () => new Promise((r) => setTimeout(r, 0));

describe("the login follows other tabs without a refresh", () => {
  beforeEach(() => {
    localStorage.clear();
    useSessionStore.setState({ session: null });
    clearPrivateQueries.mockClear();
    logout.mockClear();
  });

  it("signs out here when another tab signs out", async () => {
    useSessionStore.setState({ session: session("u1") });
    otherTab(stored(null));
    await settled();
    expect(useSessionStore.getState().session).toBeNull();
    expect(clearPrivateQueries).toHaveBeenCalled(); // this tab's private data goes too
    expect(logout).not.toHaveBeenCalled(); // the other tab already told the backend
  });

  it("signs out here when the stored login is removed", async () => {
    useSessionStore.setState({ session: session("u1") });
    otherTab(null);
    await settled();
    expect(useSessionStore.getState().session).toBeNull();
    expect(clearPrivateQueries).toHaveBeenCalled();
  });

  it("signs in here when another tab signs in", async () => {
    otherTab(stored(session("u2")));
    await settled();
    expect(useSessionStore.getState().session?.user.id).toBe("u2");
  });

  it("keeps this tab's data when the same user's details change", async () => {
    useSessionStore.setState({ session: session("u1") });
    const renamed = { ...session("u1"), user: { ...session("u1").user, firstName: "Renamed" } };
    otherTab(stored(renamed));
    await settled();
    expect(useSessionStore.getState().session?.user.firstName).toBe("Renamed");
    expect(clearPrivateQueries).not.toHaveBeenCalled();
  });

  it("ignores other keys", async () => {
    useSessionStore.setState({ session: session("u1") });
    localStorage.setItem("something-else", "x");
    window.dispatchEvent(new StorageEvent("storage", { key: "something-else", newValue: "x", storageArea: localStorage }));
    await settled();
    expect(useSessionStore.getState().session?.user.id).toBe("u1");
  });
});
