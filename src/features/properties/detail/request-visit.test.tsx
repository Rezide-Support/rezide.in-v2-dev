import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Property } from "@/types/models";
import { useRequestVisit, visitDateAllowed, visitSlotAllowed, visitSlots, visitTimeMinutes, VisitDialogs } from "./request-visit";

const mocks = vi.hoisted(() => ({ session: { status: "authenticated", session: { user: { firstName: "Asha", lastName: "Rao", phone: "9820012345" } } }, send: vi.fn(), login: vi.fn(), error: vi.fn(), success: vi.fn() }));
vi.mock("@/stores/session", () => ({ useSession: () => mocks.session }));
vi.mock("@/features/auth/sign-in-modal", () => ({ useOpenSignIn: () => mocks.login }));
vi.mock("@/services/mutations", () => ({ sendQuickListingVisit: mocks.send }));
vi.mock("sonner", () => ({ toast: { error: mocks.error, success: mocks.success } }));
const property = { id: "listing", title: "Listing", contactPersonId: "agent", realtorFirmId: "firm", enquiryReference: "B-103, Project", visitRules: { dayType: "Everyday", startTime: "10:00", endTime: "20:00" } } as Property;
const tomorrow = () => { const date = new Date(); date.setDate(date.getDate() + 1); date.setHours(0, 0, 0, 0); return date; };
beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); mocks.session.status = "authenticated"; mocks.session.session.user.phone = "9820012345"; mocks.send.mockResolvedValue({ message: "Visit request sent" }); });

describe("visit restrictions", () => {
  const now = new Date(2026, 11, 2, 13, 15);
  it("enforces weekdays, weekends, named days and past dates", () => {
    expect(visitDateAllowed(new Date(2026, 11, 1), {}, now)).toBe(false);
    expect(visitDateAllowed(new Date(2026, 11, 5), { dayType: "Weekday" }, now)).toBe(false);
    expect(visitDateAllowed(new Date(2026, 11, 5), { dayType: "Weekend" }, now)).toBe(true);
    expect(visitDateAllowed(new Date(2026, 11, 4), { dayType: "Particular Day", particularDay: "Monday, Wednesday, Friday" }, now)).toBe(true);
    expect(visitDateAllowed(new Date(2026, 11, 3), { dayType: "Particular Day", particularDay: "Friday" }, now)).toBe(false);
  });
  it("generates the reference slots and excludes past and outside-hours times", () => {
    expect(visitSlots(0).map(slot => slot.label)).toHaveLength(9);
    expect(visitSlots(0).at(-1)?.label).toBe("12:00 PM");
    expect(visitSlots(1)[0].label).toBe("12:30 PM");
    expect(visitSlots(2).at(-1)?.label).toBe("9:00 PM");
    expect(visitSlotAllowed(now, 13 * 60, property.visitRules, now)).toBe(false);
    expect(visitSlotAllowed(now, 13 * 60 + 30, property.visitRules, now)).toBe(true);
    expect(visitSlotAllowed(new Date(2026, 11, 3), 21 * 60, property.visitRules, now)).toBe(false);
    expect(visitTimeMinutes("12:30 PM")).toBe(750);
    expect(visitTimeMinutes("25:00")).toBeUndefined();
    expect(visitSlotAllowed(new Date(2026, 11, 3), 750, { startTime: "invalid" }, now)).toBe(false);
  });
});

describe("visit enquiry", () => {
  it("resumes the scheduler after login without posting anything", async () => {
    mocks.session.status = "anonymous";
    const { result, rerender } = renderHook(() => useRequestVisit(property));
    act(() => result.current.launch());
    expect(mocks.login).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem("rezide.pendingVisit")).toBe(property.id);
    mocks.session.status = "authenticated"; rerender();
    await waitFor(() => expect(result.current.open).toBe(true));
    expect(mocks.send).not.toHaveBeenCalled();
    expect(sessionStorage.getItem("rezide.pendingVisit")).toBeNull();
  });
  it("requires the broker recipient and user phone", async () => {
    const missingContact: Property = { ...property, contactPersonId: undefined };
    const { result, rerender } = renderHook(({ p }: { p: Property }) => useRequestVisit(p), { initialProps: { p: missingContact } });
    await act(() => result.current.submit(tomorrow(), "1:00 PM"));
    expect(mocks.error).toHaveBeenLastCalledWith("Broker details are unavailable right now. Please try again.");
    mocks.session.session.user.phone = ""; rerender({ p: property });
    await act(() => result.current.submit(tomorrow(), "1:00 PM"));
    expect(mocks.error).toHaveBeenLastCalledWith("Add a phone number to your profile to continue.");
    expect(mocks.send).not.toHaveBeenCalled();
  });
  it("sends the same dated message as enquiryType and notes and prevents duplicate submissions", async () => {
    let resolve!: (value: { message: string }) => void;
    mocks.send.mockReturnValue(new Promise(r => { resolve = r; }));
    const { result } = renderHook(() => useRequestVisit(property));
    act(() => result.current.launch());
    let request!: Promise<void>;
    act(() => { request = result.current.submit(tomorrow(), "1:00 PM"); void result.current.submit(tomorrow(), "1:00 PM"); });
    expect(result.current.pending).toBe(true);
    expect(mocks.send).toHaveBeenCalledOnce();
    const payload = mocks.send.mock.calls[0][0];
    expect(payload).toMatchObject({ name: "Asha Rao", phone: "9820012345", firmId: "firm", brokerId: "agent", listingId: "listing" });
    expect(payload.notes).toBe(payload.enquiryType);
    expect(payload.notes).toMatch(/^Asha Rao wants to visit on \d{2} \w{3} \d{4} at 1:00 PM for B-103, Project\. Please contact them\.$/);
    await act(async () => { resolve({ message: "Visit request sent" }); await request; });
    expect(result.current.open).toBe(false);
    expect(result.current.message).toBe("Visit request sent");
  });
  it("keeps the scheduler open after failure and allows retry", async () => {
    mocks.send.mockRejectedValueOnce(new Error("failed"));
    const { result } = renderHook(() => useRequestVisit(property));
    act(() => result.current.launch());
    await act(() => result.current.submit(tomorrow(), "1:00 PM"));
    expect(result.current.open).toBe(true);
    expect(result.current.pending).toBe(false);
    await act(() => result.current.submit(tomorrow(), "1:00 PM"));
    expect(result.current.message).toBe("Visit request sent");
  });
  it("shows the calendar and afternoon slots, clearing the chosen slot when the date changes", async () => {
    const submit = vi.fn();
    const action = { open: true, pending: false, message: null, launch: vi.fn(), submit, close: vi.fn(), dismiss: vi.fn() };
    render(<VisitDialogs action={action} property={property} />);
    expect(screen.getByRole("heading", { name: "Schedule a visit" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Afternoon" })).toHaveAttribute("aria-selected", "true");
    const next = tomorrow();
    await userEvent.click(screen.getByRole("button", { name: next.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) }));
    await userEvent.click(screen.getByRole("button", { name: "1:00 PM" }));
    expect(screen.getByRole("button", { name: "Schedule visit" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Schedule visit" }));
    expect(submit).toHaveBeenCalledWith(next, "1:00 PM");
    await userEvent.click(screen.getByRole("button", { name: next.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) }));
    expect(screen.getByRole("button", { name: "Schedule visit" })).toBeDisabled();
  });
});
