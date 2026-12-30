"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api/client";
import { cleanPersonalNameInput, personalNameMessage, personalNamePattern } from "@/lib/personal-name";
import { indianMobile, requiredEmail } from "@/lib/validation";
import { fetchDeveloperContact, fetchProjectDeveloperContact, type DeveloperContact } from "@/services/developers";
import { sendDeveloperContactLead, type DeveloperContactLead } from "@/services/mutations";
import { useSession } from "@/stores/session";
import type { Project } from "@/types/models";

/*
 * The Contact Builder's form (see contact-builder.tsx), in its own file so that its validation
 * code (zod) loads only when the dialog opens (performance audit PERF-25).
 */

type Reason = NonNullable<DeveloperContactLead["reasonToBuy"]>;
type Need = NonNullable<DeveloperContactLead["needPropertyIn"]>;

const REASONS: { label: string; value: Reason }[] = [
  { label: "Investment", value: "Investment" },
  { label: "Self Use", value: "Self Use" },
];
const NEEDS: { label: string; value: Need }[] = [
  { label: "< 3 months", value: "Less than 3 months" },
  { label: "< 6 months", value: "Less than 6 months" },
  { label: "6+ months", value: "More than 6 months" },
];

type Values = {
  name: string;
  mobile: string;
  email: string;
  broker?: boolean;
  reason?: Reason;
  need?: Need;
  homeLoan: boolean;
  siteVisits: boolean;
  terms: boolean;
};
type Errors = Partial<Record<"name" | "mobile" | "email" | "broker" | "reason" | "terms", string>>;

export function validateContact(v: Values): Errors {
  const e: Errors = {};
  if (!v.name.trim()) e.name = "Name cannot be empty";
  else if (!personalNamePattern.test(v.name.trim())) e.name = personalNameMessage;
  else if (v.name.trim().length > 60) e.name = "Keep your name to 60 characters or fewer.";
  if (!v.mobile.trim()) e.mobile = "Mobile cannot be empty";
  else if (!indianMobile.safeParse(v.mobile.replace(/[\s-]/g, "").replace(/^\+?91(?=\d{10}$)/, "")).success) {
    e.mobile = "Enter a valid 10-digit Indian mobile number.";
  }
  if (!v.email.trim()) e.email = "Email cannot be empty";
  else if (!requiredEmail.safeParse(v.email).success) e.email = "Enter a valid email address.";
  if (v.broker === undefined) e.broker = "Please specify if you are a broker";
  if (v.broker === false && !v.reason) e.reason = "Reason to buy cannot be empty";
  if (!v.terms) e.terms = "You must accept the terms & conditions";
  return e;
}

function Choice({ selected, invalid, onClick, children }: { selected: boolean; invalid?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "h-10 w-full rounded-full border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-black focus-visible:outline-none lg:text-sm",
        selected ? "border-black bg-black text-white hover:bg-black/90" : "border-gray-200 bg-gray-50 text-black hover:bg-gray-100",
        invalid && !selected && "border-red-400",
      )}
    >
      {children}
    </button>
  );
}

const inputCls = (invalid?: string) =>
  cn("h-12 w-full rounded-2xl border border-gray-300 px-4 text-xs outline-none focus-visible:border-black lg:text-base", invalid && "border-red-400");

export function ContactForm({ project: p, developerName, developerId, onContact }: { project: Project; developerName: string; developerId?: string; onContact: (c: DeveloperContact) => void }) {
  const { session } = useSession();
  const user = session?.user;
  const [v, setV] = useState<Values>({
    name: user ? `${user.firstName} ${user.lastName}`.trim() : "",
    mobile: (user?.phone ?? "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "").slice(0, 10),
    email: user?.email ?? "",
    homeLoan: false,
    siteVisits: false,
    terms: false,
  });
  const [errors, setErrors] = useState<Errors>({});
  const [mobileOverflow, setMobileOverflow] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const set = <K extends keyof Values>(k: K, value: Values[K]) => {
    setV((prev) => ({ ...prev, [k]: value }));
    setErrors((prev) => ({ ...prev, [k]: undefined, ...(k === "broker" && value === true ? { reason: undefined } : {}) }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const found = validateContact(v);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSubmitError(null);
    setSubmitting(true);
    try {
      // As on rezide.in: the lead is sent first, and a failure there doesn't stop the details.
      await sendDeveloperContactLead({
        name: v.name.trim(),
        mobile: v.mobile.trim(),
        email: v.email.trim(),
        developerName,
        projectName: p.name,
        location: `${p.locality}, ${p.city}`,
        isPropertyBroker: v.broker === true,
        reasonToBuy: v.reason,
        needPropertyIn: v.need,
        homeLoanInterest: v.homeLoan,
        siteVisitInterest: v.siteVisits,
        budgetMin: p.priceFrom,
        budgetMax: p.priceTo,
        pageUrl: window.location.href,
      }).catch(() => undefined);
      // Project cards know no developer id: the server finds the developer from the project.
      onContact(await (developerId ? fetchDeveloperContact(developerId) : fetchProjectDeveloperContact(p.id)));
    } catch (error) {
      setSubmitError(
        !developerId && error instanceof ApiError && error.status === 404
          ? "Developer details are not available for this project."
          : "Unable to fetch contact details. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const errorText = (msg?: string) => (msg ? <span className="text-xs text-red-600">{msg}</span> : null);

  return (
    <form noValidate onSubmit={submit} className="flex w-full flex-col items-center justify-center">
      <div className="grid w-full grid-cols-1 gap-4 p-2 sm:grid-cols-2">
        {/* Left */}
        <div className="flex flex-col gap-4">
          <div className="flex w-full flex-col gap-2 rounded-2xl border border-gray-300 p-4">
            <p className="text-xs font-semibold lg:text-base">Advertised by Developer</p>
            <p className="text-sm font-medium text-gray-400 uppercase lg:text-base">{developerName}</p>
          </div>
          <h3 className="text-xs font-semibold text-gray-800 lg:text-base">Fill the below form to get sponsor contact info.</h3>
          <label className="flex flex-col gap-1">
            <span className="sr-only">Name</span>
            <input value={v.name} maxLength={60} onChange={(e) => set("name", cleanPersonalNameInput(e.currentTarget))} placeholder="Name" autoComplete="name" aria-invalid={!!errors.name} className={inputCls(errors.name)} />
            <span aria-live="polite" className="empty:hidden">
              {errorText(errors.name ?? (v.name.length >= 60 ? "Name cannot exceed 60 characters." : undefined))}
            </span>
          </label>
          <label className="flex flex-col gap-1">
            <span className="sr-only">Mobile number</span>
            <input
              value={v.mobile}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
                setMobileOverflow(digits.length > 10);
                if (digits.length > 10 && v.mobile.length === 10) return;
                set("mobile", digits.slice(0, 10));
              }}
              placeholder="Mobile No."
              inputMode="numeric"
              autoComplete="tel-national"
              aria-invalid={!!errors.mobile}
              className={inputCls(errors.mobile)}
            />
            <span aria-live="polite" className="empty:hidden">
              {errorText(mobileOverflow ? "Mobile number cannot exceed 10 digits." : errors.mobile)}
            </span>
          </label>
          <label className="flex flex-col gap-1">
            <span className="sr-only">Email</span>
            <input value={v.email} onChange={(e) => set("email", e.target.value)} placeholder="Email" type="email" autoComplete="email" aria-invalid={!!errors.email} className={inputCls(errors.email)} />
            {errorText(errors.email)}
          </label>
        </div>

        {/* Right */}
        <div>
          <fieldset className="my-2">
            <legend className={cn("mb-2 text-xs font-semibold text-gray-800 lg:text-base", errors.broker && "text-red-500")}>Are you a property broker*</legend>
            <div className="flex gap-2">
              <Choice selected={v.broker === false} invalid={!!errors.broker} onClick={() => set("broker", false)}>
                No
              </Choice>
              <Choice selected={v.broker === true} invalid={!!errors.broker} onClick={() => set("broker", true)}>
                Yes
              </Choice>
            </div>
            {errors.broker && <p className="mt-2 text-xs text-red-500">{errors.broker}</p>}
          </fieldset>

          {v.broker !== true && (
            <>
              <fieldset className="my-2">
                <legend className={cn("mb-2 text-xs font-semibold text-gray-800 lg:text-base", errors.reason && "text-red-500")}>Reason to buy*</legend>
                <div className="flex gap-2">
                  {REASONS.map((o) => (
                    <Choice key={o.value} selected={v.reason === o.value} invalid={!!errors.reason} onClick={() => set("reason", o.value)}>
                      {o.label}
                    </Choice>
                  ))}
                </div>
                {errors.reason && <p className="mt-2 text-xs text-red-400">{errors.reason}</p>}
              </fieldset>
              <fieldset className="my-2">
                <legend className="text-xs font-semibold text-gray-800 lg:text-base">Need property in</legend>
                <p className="mb-2 text-xs text-gray-400 lg:text-base">Help us get you the best property by entering below details.</p>
                <div className="flex gap-2">
                  {NEEDS.map((o) => (
                    <Choice key={o.value} selected={v.need === o.value} onClick={() => set("need", v.need === o.value ? undefined : o.value)}>
                      {o.label}
                    </Choice>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          <div className="my-6 flex flex-col gap-2">
            {v.broker !== true && (
              <>
                <label className="flex items-center gap-2">
                  <Checkbox checked={v.homeLoan} onCheckedChange={(c) => set("homeLoan", c === true)} />
                  <span className="text-xs text-gray-400">I am interested in home loan</span>
                </label>
                <label className="flex items-center gap-2">
                  <Checkbox checked={v.siteVisits} onCheckedChange={(c) => set("siteVisits", c === true)} />
                  <span className="text-xs text-gray-400">I am interested in site visits</span>
                </label>
              </>
            )}
            <label className="flex items-center gap-2">
              <Checkbox checked={v.terms} onCheckedChange={(c) => set("terms", c === true)} aria-invalid={!!errors.terms} className={cn(errors.terms && "border-red-400")} />
              <span className={cn("text-xs text-gray-400", errors.terms && "text-red-400")}>I agree to the Terms &amp; Conditions and Privacy Policy</span>
            </label>
            {errors.terms && <p className="text-xs text-red-400">{errors.terms}</p>}
          </div>
        </div>
      </div>
      {submitError && (
        <p role="alert" className="mb-4 text-xs text-red-500">
          {submitError}
        </p>
      )}
      <Button type="submit" className="h-auto w-auto rounded-xl px-6 py-4" disabled={submitting}>
        {submitting ? "Processing..." : "Get Contact Details"}
      </Button>
    </form>
  );
}

