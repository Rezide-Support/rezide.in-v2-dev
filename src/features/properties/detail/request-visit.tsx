"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useOpenSignIn } from "@/features/auth/sign-in-modal";
import { useSession } from "@/stores/session";
import { sendQuickListingVisit } from "@/services/mutations";
import type { Property } from "@/types/models";

type Rules = Property["visitRules"];
const PENDING_VISIT = "rezide.pendingVisit";
const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
export function visitDateAllowed(date: Date, rules: Rules, now = new Date()) {
  if (!Number.isFinite(date.getTime()) || midnight(date) < midnight(now)) return false;
  const day = date.getDay(), pattern = rules?.dayType?.trim().toLowerCase() || "everyday";
  if (pattern === "weekday") return day > 0 && day < 6;
  if (pattern === "weekend") return day === 0 || day === 6;
  if (pattern === "particular day") return (rules?.particularDay ?? "").toLowerCase().split(",").map(value => value.trim()).includes(weekdays[day]);
  return true;
}

/** Match the reference: visiting dates and ISO times are interpreted in browser-local time. */
export function visitTimeMinutes(value?: string): number | undefined {
  if (!value?.trim()) return undefined;
  const clock = /^(\d{1,2}):(\d{2})(?::[0-5]\d)?(?:\s*(AM|PM))?$/i.exec(value.trim());
  if (clock) {
    let hours = Number(clock[1]); const minutes = Number(clock[2]);
    if (minutes > 59 || hours > (clock[3] ? 12 : 23) || (clock[3] && hours === 0)) return undefined;
    if (clock[3]) hours = hours % 12 + (clock[3].toUpperCase() === "PM" ? 12 : 0);
    return hours * 60 + minutes;
  }
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed.getHours() * 60 + parsed.getMinutes() : undefined;
}
export const visitSlots = (group: number) => Array.from({ length: 9 }, (_, index) => {
  const minutes = [480, 750, 1020][group] + index * 30;
  const hours = Math.floor(minutes / 60);
  return { minutes, label: `${hours % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}` };
});
export function visitSlotAllowed(date: Date, minutes: number, rules: Rules, now = new Date()) {
  if (!visitDateAllowed(date, rules, now)) return false;
  const start = visitTimeMinutes(rules?.startTime), end = visitTimeMinutes(rules?.endTime);
  // Malformed supplied hours must not silently offer appointments outside the listing's hours.
  if ((rules?.startTime && start === undefined) || (rules?.endTime && end === undefined)) return false;
  if ((start !== undefined && minutes < start) || (end !== undefined && minutes > end)) return false;
  return midnight(date).getTime() !== midnight(now).getTime() || minutes > now.getHours() * 60 + now.getMinutes();
}

export function useRequestVisit(property?: Property) {
  const { session, status } = useSession();
  const openSignIn = useOpenSignIn();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const busy = useRef(false);
  useEffect(() => {
    if (status !== "authenticated" || !property?.id) return;
    try {
      if (sessionStorage.getItem(PENDING_VISIT) !== property.id) return;
      const frame = requestAnimationFrame(() => { sessionStorage.removeItem(PENDING_VISIT); setOpen(true); });
      return () => cancelAnimationFrame(frame);
    } catch { /* Storage may be unavailable; the button remains usable. */ }
  }, [status, property?.id]);
  const launch = () => {
    if (status !== "authenticated") {
      if (property?.id) { try { sessionStorage.setItem(PENDING_VISIT, property.id); } catch {} }
      openSignIn(); return;
    }
    setOpen(true);
  };
  const submit = async (date: Date, slot: string) => {
    if (busy.current) return;
    if (status !== "authenticated" || !session) { launch(); return; }
    if (!property?.id || !property.contactPersonId || !property.realtorFirmId) { toast.error("Broker details are unavailable right now. Please try again."); return; }
    if (!session.user.phone?.trim()) { toast.error("Add a phone number to your profile to continue."); return; }
    const choice = [0, 1, 2].flatMap(visitSlots).find(value => value.label === slot);
    if (!choice || !visitSlotAllowed(date, choice.minutes, property.visitRules)) { toast.error("Please select an available date and time."); return; }
    busy.current = true; setPending(true);
    try {
      const name = `${session.user.firstName ?? ""} ${session.user.lastName ?? ""}`.trim() || "Rezide User";
      const reference = property.enquiryReference || property.title.trim();
      const formatted = `${String(date.getDate()).padStart(2, "0")} ${date.toLocaleString("en-GB", { month: "short" })} ${date.getFullYear()}`;
      const notes = `${name} wants to visit on ${formatted} at ${slot}${reference ? ` for ${reference}` : ""}. Please contact them.`;
      const result = await sendQuickListingVisit({ name, phone: session.user.phone, firmId: property.realtorFirmId, brokerId: property.contactPersonId, listingId: property.id, enquiryType: notes, notes });
      const text = result.message?.trim() || "Your request has been submitted.";
      setOpen(false); setMessage(text); toast.success(text);
    } catch { toast.error("Unable to submit your request. Please try again."); }
    finally { busy.current = false; setPending(false); }
  };
  return { open, pending, message, launch, submit, close: () => { if (!busy.current) setOpen(false); }, dismiss: () => setMessage(null) };
}
export type RequestVisitAction = ReturnType<typeof useRequestVisit>;

function SchedulePicker({ rules, action }: { rules: Rules; action: RequestVisitAction }) {
  const [date, setDate] = useState(() => {
    const today = midnight(new Date());
    for (let offset = 0; offset < 7; offset++) {
      const next = new Date(today); next.setDate(today.getDate() + offset);
      if (visitDateAllowed(next, rules)) return next;
    }
    return today;
  });
  const [month, setMonth] = useState(() => new Date(date.getFullYear(), date.getMonth(), 1));
  const [group, setGroup] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches ? (new Date().getHours() < 12 ? 0 : new Date().getHours() < 17 ? 1 : 2) : 1);
  const [slot, setSlot] = useState("");
  const first = new Date(month); first.setDate(1 - month.getDay());
  const weeks = Math.ceil((month.getDay() + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7);
  const dates = Array.from({ length: weeks * 7 }, (_, index) => { const day = new Date(first); day.setDate(first.getDate() + index); return day; });
  const choice = [0, 1, 2].flatMap(visitSlots).find(value => value.label === slot);
  const valid = choice && visitSlotAllowed(date, choice.minutes, rules);
  return <>
    <div className="grid gap-6 border-t border-rez-smoke pt-6 sm:grid-cols-2 sm:gap-10">
      <div className="mx-auto w-full max-w-[300px]">
        <div className="mb-3 flex items-center justify-between"><Button variant="outline" size="icon-sm" aria-label="Previous month" disabled={month <= new Date(new Date().getFullYear(), new Date().getMonth(), 1)} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft className="size-4" /></Button><span className="text-sm font-medium">{month.toLocaleString("en-GB", { month: "long", year: "numeric" })}</span><Button variant="outline" size="icon-sm" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight className="size-4" /></Button></div>
        <div className="grid grid-cols-7 text-center text-xs text-rez-graphite">{["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(day => <span key={day} className="py-2">{day}</span>)}</div>
        <div className="grid grid-cols-7 gap-y-1">{dates.map(day => <button type="button" key={day.toISOString()} aria-label={day.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} aria-pressed={day.getTime() === date.getTime()} disabled={!visitDateAllowed(day, rules) || action.pending} onClick={() => { setDate(day); setSlot(""); }} className={`mx-auto flex size-9 items-center justify-center rounded-md text-sm hover:bg-rez-cloud disabled:text-rez-steel disabled:hover:bg-transparent ${day.getTime() === date.getTime() ? "bg-[#18181b] text-white hover:bg-[#18181b]" : day.getMonth() !== month.getMonth() ? "text-rez-graphite" : "text-black"}`}>{day.getDate()}</button>)}</div>
      </div>
      <div><h3 className="mb-4 border-b border-rez-smoke pb-4 text-2xl font-semibold">Pick a time</h3><div role="tablist" aria-label="Time of day" className="mb-2 flex rounded-full border border-rez-smoke p-1 shadow-sm">{["Morning", "Afternoon", "Evening"].map((label, index) => <button type="button" role="tab" aria-selected={index === group} key={label} onClick={() => setGroup(index)} className={`min-h-8 flex-1 rounded-full px-2 text-xs font-medium ${index === group ? "bg-black text-white shadow-sm" : "text-rez-graphite"}`}>{label}</button>)}</div><div className="grid grid-cols-3 gap-2">{visitSlots(group).map(value => <button type="button" key={value.label} aria-pressed={slot === value.label} disabled={action.pending || !visitSlotAllowed(date, value.minutes, rules)} onClick={() => setSlot(value.label)} className={`min-h-10 rounded-full border border-rez-smoke px-2 py-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-35 ${slot === value.label ? "bg-black text-white" : "bg-white hover:bg-rez-cloud"}`}>{value.label}</button>)}</div></div>
    </div>
    <Button className="mt-2 w-full rounded-md" disabled={!valid || action.pending} onClick={() => void action.submit(date, slot)}>{action.pending ? "Scheduling..." : "Schedule visit"}</Button>
  </>;
}

export function VisitDialogs({ action, property }: { action: RequestVisitAction; property: Property }) {
  return <>
    <Dialog open={action.open} onOpenChange={open => { if (!open) action.close(); }}><DialogContent className="gap-4 rounded-lg p-6 sm:max-w-[750px] max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:max-h-[90dvh] max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-2xl" onInteractOutside={event => { if (action.pending) event.preventDefault(); }}>
      <DialogTitle className="text-center text-lg font-semibold">Schedule a visit</DialogTitle><DialogDescription className="mb-1 text-center text-sm">Select a date and time that works for you</DialogDescription>
      {action.open && <SchedulePicker rules={property.visitRules} action={action} />}
    </DialogContent></Dialog>
    <Dialog open={action.message !== null} onOpenChange={open => { if (!open) action.dismiss(); }}><DialogContent className="gap-5 rounded-lg p-6 sm:max-w-[450px]">
      <DialogTitle className="text-center text-lg">Visit request submitted</DialogTitle><span className="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-100"><CheckCircle2 className="size-10 text-emerald-600" /></span><DialogDescription className="text-center text-sm">{action.message}</DialogDescription><Button className="w-full rounded-md" onClick={action.dismiss}>OK</Button>
    </DialogContent></Dialog>
  </>;
}
