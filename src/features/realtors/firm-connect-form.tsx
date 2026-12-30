"use client";

import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import type { CountryIso2 } from "react-international-phone";
import { toast } from "sonner";
import { CountryCodeSelect, dialCodeOf } from "@/components/common/country-code-select";
import { errorMessage } from "@/lib/api/client";
import { cleanPersonalNameInput, personalNameMessage, personalNamePattern } from "@/lib/personal-name";
import { cn } from "@/lib/utils";
import { sendFirmEnquiry } from "@/services/mutations";
import { useSession } from "@/stores/session";

const FIELD =
  "h-10 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_LENGTH = 10;

function nationalPhoneDigits(value: string, country: CountryIso2) {
  const digits = value.replace(/\D/g, "");
  const dialCode = dialCodeOf(country);
  return value.trimStart().startsWith("+") && digits.startsWith(dialCode)
    ? digits.slice(dialCode.length)
    : digits;
}

type Values = { fullName: string; phone: string; email: string };
type Errors = Partial<Record<keyof Values, string>>;

function validate(v: Values): Errors {
  const e: Errors = {};
  if (!v.fullName.trim()) e.fullName = "Full name is required";
  else if (!personalNamePattern.test(v.fullName.trim())) e.fullName = personalNameMessage;
  if (v.phone.length !== PHONE_LENGTH) e.phone = "Enter valid number";
  if (!EMAIL.test(v.email.trim())) e.email = "Please enter a valid email address";
  return e;
}

/**
 * rezide.in's firm-page form: First Name, Last Name, phone (country picker) and Email, then
 * "Connect with me". It goes to the Rezide backend (POST /v1/contact/form/realtor) and shows
 * "Request received" for 30 seconds, as rezide.in does.
 */
export function FirmConnectForm({ firmId }: { firmId: string }) {
  const { session } = useSession();
  const user = session?.user;
  const savedPhone = nationalPhoneDigits(user?.phone ?? "", "in");
  const empty: Values = {
    fullName: [user?.firstName, user?.lastName].map((part) => part?.trim()).filter(Boolean).join(" "),
    phone: savedPhone.length <= PHONE_LENGTH ? savedPhone : "",
    email: user?.email ?? "",
  };
  const [values, setValues] = useState<Values>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [country, setCountry] = useState<CountryIso2>("in");
  const [done, setDone] = useState<{ title: string; description: string } | null>(null);

  // Signed-in visitors start with their own details, as on rezide.in.
  const userKey = user ? `${user.firstName}|${user.lastName}|${user.phone}|${user.email ?? ""}` : "";
  // Adjusted during render (not in an effect) when the signed-in user changes, e.g. once the session loads.
  const [prevUserKey, setPrevUserKey] = useState(userKey);
  if (prevUserKey !== userKey) {
    setPrevUserKey(userKey);
    if (userKey) setValues((v) => (v.fullName || v.phone || v.email ? v : empty));
  }
  useEffect(() => {
    if (!done) return;
    const t = window.setTimeout(() => setDone(null), 30_000);
    return () => window.clearTimeout(t);
  }, [done]);

  const mutation = useMutation({
    mutationFn: (v: Values) =>
      sendFirmEnquiry({ firmId, firstName: v.fullName, lastName: "", email: v.email, mobile: `+${dialCodeOf(country)}${v.phone}` }),
    onSuccess: (res, v) => {
      const name = v.fullName.trim();
      setDone({ title: "Request received", description: res?.message || `Thanks${name ? `, ${name}` : ""}! Our realtor partner will reach out shortly.` });
      toast.success(res?.message || "Your request has been submitted.");
      setValues(empty);
      setCountry("in");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const set = (key: keyof Values) => (value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) return;
    mutation.mutate(values);
  };

  if (done) {
    return (
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-3 p-6 text-center">
        <span className="rounded-full bg-emerald-50 p-3">
          <CheckCircle2 className="size-8 text-emerald-600" aria-hidden />
        </span>
        <p className="text-base font-semibold text-emerald-700">{done.title}</p>
        <p className="text-sm text-rez-graphite">{done.description}</p>
      </div>
    );
  }

  const error = (key: keyof Values) =>
    errors[key] ? (
      <p id={`firm-${key}-error`} className="mt-1 ml-1 text-[0.8rem] font-medium text-destructive">
        {errors[key]}
      </p>
    ) : null;

  return (
    <form noValidate onSubmit={submit} aria-label="Connect with this firm">
      <div className="flex flex-col gap-4 p-3 pt-7">
        <div>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Full name
            <input placeholder="Full name" value={values.fullName} onChange={(e) => set("fullName")(cleanPersonalNameInput(e.currentTarget))} aria-invalid={!!errors.fullName} aria-describedby={errors.fullName ? "firm-fullName-error" : undefined} autoComplete="name" className={cn(FIELD, "font-normal")} />
          </label>
          {error("fullName")}
        </div>
        <div>
          <div className={cn("flex h-10 items-center rounded-md border border-input focus-within:ring-1 focus-within:ring-ring", errors.phone && "border-destructive")}>
            <CountryCodeSelect value={country} onChange={setCountry} className="self-stretch [&>span]:hidden" />
            <span className="pl-3 text-sm" aria-hidden>
              +{dialCodeOf(country)}
            </span>
            <input
              aria-label="Phone number"
              type="tel"
              inputMode="numeric"
              value={values.phone}
              onChange={(e) => set("phone")(nationalPhoneDigits(e.target.value, country).slice(0, PHONE_LENGTH))}
              aria-invalid={!!errors.phone}
              aria-describedby={errors.phone ? "firm-phone-error" : undefined}
              autoComplete="tel-national"
              className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-sm outline-none"
            />
          </div>
          {error("phone")}
        </div>
        <div>
          <input aria-label="Email" type="email" placeholder="Email" value={values.email} onChange={(e) => set("email")(e.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? "firm-email-error" : undefined} autoComplete="email" className={FIELD} />
          {error("email")}
        </div>
      </div>
      <div className="mt-1 flex flex-col items-center gap-2 p-3">
        <button
          type="submit"
          disabled={mutation.isPending}
          aria-busy={mutation.isPending}
          className="h-10 w-full rounded-md bg-[#18181b] text-xs font-semibold text-white hover:bg-[#18181b]/90 disabled:opacity-60 sm:text-sm"
        >
          {mutation.isPending ? "Sending..." : "Connect with me"}
        </button>
        <p className="text-center text-[11px] text-rez-graphite">
          By submitting this form you agree to our
          <a href="https://rezide.in/terms-conditions" target="_blank" rel="noopener noreferrer" className="px-1 font-medium text-black">
            Terms &amp; Conditions
          </a>
          and
          <a href="https://rezide.in/privacy-policy" target="_blank" rel="noopener noreferrer" className="px-1 font-medium text-black">
            Privacy Policy
          </a>
          , and consent to being contacted by Rezide and its partner realtors.
        </p>
      </div>
    </form>
  );
}
