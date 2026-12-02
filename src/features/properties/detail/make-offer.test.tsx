import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Property } from "@/types/models";
import { useMakeOffer } from "./make-offer";

const mocks = vi.hoisted(() => ({
  session: { status: "authenticated", session: { user: { firstName: " Asha", lastName: "Rao ", phone: "9820012345" } } },
  send: vi.fn(), login: vi.fn(), error: vi.fn(), success: vi.fn(),
}));
vi.mock("@/stores/session", () => ({ useSession: () => mocks.session }));
vi.mock("@/features/auth/sign-in-modal", () => ({ useOpenSignIn: () => mocks.login }));
vi.mock("@/services/mutations", () => ({ sendQuickListingOffer: mocks.send }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.success } }));
const property = { id: "listing", contactPersonId: "agent", realtorFirmId: "firm", title: "Listing title", enquiryReference: "B-103, Project" } as Property;

describe("quick offer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.session.status = "authenticated";
    mocks.session.session.user.phone = "9820012345";
    mocks.send.mockResolvedValue({ message: "Request sent" });
  });
  it("opens login without submitting, including after login completes", async () => {
    mocks.session.status = "anonymous";
    const { result, rerender } = renderHook(() => useMakeOffer(property));
    await act(() => result.current.submit());
    expect(mocks.login).toHaveBeenCalledOnce();
    mocks.session.status = "authenticated";
    rerender();
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("requires the contact recipient and profile phone", async () => {
    const missing: Property = { ...property, contactPersonId: undefined };
    const { result, rerender } = renderHook(({ p }) => useMakeOffer(p), { initialProps: { p: missing } });
    await act(() => result.current.submit());
    expect(mocks.error).toHaveBeenLastCalledWith("Broker details are unavailable right now. Please try again.");
    mocks.session.session.user.phone = "";
    rerender({ p: property });
    await act(() => result.current.submit());
    expect(mocks.error).toHaveBeenLastCalledWith("Add a phone number to your profile to continue.");
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("deduplicates pending clicks and confirms success without navigation", async () => {
    let resolve!: (value: { message: string }) => void;
    mocks.send.mockReturnValue(new Promise(r => { resolve = r; }));
    const { result } = renderHook(() => useMakeOffer(property));
    let request!: Promise<void>;
    act(() => { request = result.current.submit(); void result.current.submit(); });
    expect(result.current.pending).toBe(true);
    expect(mocks.send).toHaveBeenCalledExactlyOnceWith({ name: "Asha Rao", phone: "9820012345", firmId: "firm", brokerId: "agent", listingId: "listing", enquiryType: "I want to make an offer for B-103, Project" });
    await act(async () => { resolve({ message: "Request sent" }); await request; });
    expect(result.current.pending).toBe(false);
    expect(result.current.message).toBe("Request sent");
    act(() => result.current.dismiss());
    expect(result.current.message).toBeNull();
  });
  it("allows retry after a failure and uses the fallback success message", async () => {
    mocks.send.mockRejectedValueOnce(new Error("failure"));
    const { result } = renderHook(() => useMakeOffer(property));
    await act(() => result.current.submit());
    expect(result.current.pending).toBe(false);
    expect(mocks.error).toHaveBeenCalledWith("Unable to submit your request. Please try again.");
    mocks.send.mockResolvedValueOnce({});
    await act(() => result.current.submit());
    expect(result.current.message).toBe("Your request has been submitted.");
  });
});
