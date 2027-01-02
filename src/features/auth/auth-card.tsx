"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState } from "react";
import type { CountryIso2 } from "react-international-phone";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Icon } from "@/components/brand/icon";
import { Field, FormError } from "@/components/common/form-field";
import { NativeSelect } from "@/components/common/native-select";
import { OtpInput } from "@/components/common/otp-input";
import { PasswordInput } from "@/components/common/password-input";
import { PhoneInput } from "@/components/common/phone-input";
import { dialCodeOf } from "@/components/common/country-code-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError, errorMessage } from "@/lib/api/client";
import { OTP_LENGTH } from "@/lib/constants";
import { formatPhone } from "@/lib/format";
import { indianMobile, optionalEmail, otpCode, personName, reraId, requiredEmail } from "@/lib/validation";
import { useSessionStore } from "@/stores/session";
import { assertNewCustomer, fetchSalutations } from "@/services/auth";
import type { Session, UserRole } from "@/types/models";
import { cn } from "@/lib/utils";
import { useOtpFlow } from "./use-otp-flow";

export type AuthMode = "signin" | "signup";
export type Audience = "customer" | "realtor";

export const REALTOR_CITIES = ["Mumbai", "Pune", "Bengaluru", "Delhi NCR", "Hyderabad", "Chennai", "Ahmedabad", "Kolkata"];
const ASSOCIATIONS = ["NAR-India Independent", "NAR-India, AREA", "NAR-India, SMART", "NAR-India, TREK", "Other association"];

/** Another country's mobile number (the country picker): digits only, 6 to 14 of them. */
const otherMobile = z.string().trim().min(1, "Enter your mobile number.").regex(/^\d{6,14}$/, "Enter a valid mobile number.");
type PhoneRule = typeof indianMobile | typeof otherMobile;

const signinSchema = (phone: PhoneRule) => z.object({ phone });
// The backend hashes a password for every new customer (rezide.in's sign-up asks for one); without it
// `add/customer` fails with 500 "Illegal arguments: undefined, string". Sign-in itself stays OTP-only.
const customerSignupSchema = (phone: PhoneRule) => z
  .object({
    salutation: z.string(),
    firstName: personName("first name"),
    lastName: personName("last name"),
    email: optionalEmail,
    phone,
    password: z.string().min(6, "Password must be at least 6 characters.").max(128, "Password is too long."),
    confirmPassword: z.string().min(1, "Confirm your password."),
  })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords don’t match.", path: ["confirmPassword"] });
const realtorSignupSchema = (phone: PhoneRule) => z.object({
  firstName: personName("first name"),
  lastName: personName("last name"),
  firm: z.string().trim().min(2, "Enter your firm name."),
  reraId,
  city: z.string().min(1, "Choose your city."),
  association: z.string(),
  email: requiredEmail,
  phone,
});

type DetailsValues = {
  phone: string;
  salutation?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  firm?: string;
  reraId?: string;
  city?: string;
  association?: string;
  password?: string;
  confirmPassword?: string;
};

/** Only same-origin relative paths are accepted as post-login destinations. */
export function safeNext(next: string | null): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}

export function landingFor(role: UserRole) {
  return role === "realtor" ? "/dashboard" : role === "owner" ? "/dashboard/my-listings/my-visits" : "/dashboard/my-searches/viewed";
}

function DetailsStep({
  mode,
  audience,
  onSubmit,
  pending,
  error,
}: {
  mode: AuthMode;
  audience: Audience;
  onSubmit: (v: DetailsValues) => void;
  pending: boolean;
  error: unknown;
}) {
  const customerSignup = mode === "signup" && audience === "customer";
  const salutations = useQuery({
    queryKey: ["signup", "salutations"],
    queryFn: fetchSalutations,
    enabled: customerSignup,
    staleTime: 10 * 60_000,
  });
  // As the old site: India by default; the flag opens every country. The rule follows the country.
  const [country, setCountry] = useState<CountryIso2>("in");
  // The resolver reads the country from a ref; the handler below keeps it in step with the state.
  const countryRef = useRef(country);
  const schemaFor = (iso2: CountryIso2) => {
    const phone = iso2 === "in" ? indianMobile : otherMobile;
    return mode === "signin" ? signinSchema(phone) : audience === "realtor" ? realtorSignupSchema(phone) : customerSignupSchema(phone);
  };
  const { register, handleSubmit, control, formState, setError, clearErrors } = useForm<DetailsValues>({
    resolver: (values, context, options) => zodResolver(schemaFor(countryRef.current) as z.ZodType<DetailsValues, DetailsValues>)(values, context, options),
    defaultValues: { phone: "", salutation: "", firstName: "", lastName: "", email: "", firm: "", reraId: "", city: "", association: "", password: "", confirmPassword: "" },
    mode: "onTouched",
  });
  const e = formState.errors;
  const [lastError, setLastError] = useState<unknown>(null);
  if (error !== lastError) {
    setLastError(error);
    if (error instanceof ApiError && error.fieldErrors?.phone) setError("phone", { message: error.fieldErrors.phone });
    if (error instanceof ApiError && error.fieldErrors?.email) setError("email", { message: error.fieldErrors.email });
  }

  return (
    <form
      noValidate
      // Another country's number goes with its own code ("+1 4155550123"); Indian numbers as before.
      onSubmit={handleSubmit((v) => onSubmit(country === "in" ? v : { ...v, phone: `+${dialCodeOf(country)} ${v.phone}` }))}
      className={cn(
        "flex flex-col gap-3.5",
        mode === "signup" && "gap-4 [&_label]:text-sm [&_[data-slot=input]]:h-12 [&_[data-slot=input]:not([aria-invalid=true])]:border-[#191b20] [&_[data-slot=input]:focus-visible]:ring-2 [&_[data-slot=input]:focus-visible]:ring-black/15",
      )}
    >
      {mode === "signup" && (
        <div className="grid grid-cols-2 gap-2.5">
          {customerSignup && (
            <Controller
              name="salutation"
              control={control}
              render={({ field }) => (
                <Select value={field.value ?? ""} onValueChange={(value) => field.onChange(value === "__none__" ? "" : value)} disabled={salutations.isPending || salutations.isError}>
                  <Field label="Salutation" className="col-span-2" hint={salutations.isError ? (
                    <button type="button" onClick={() => void salutations.refetch()} className="underline">Retry loading salutations</button>
                  ) : undefined}>
                    <SelectTrigger ref={field.ref} onBlur={field.onBlur} className="w-full rounded-full border-[#191b20] bg-white px-4 data-[size=default]:h-12">
                      <SelectValue placeholder={salutations.isPending ? "Loading…" : "Select"} />
                    </SelectTrigger>
                  </Field>
                  <SelectContent position="popper" className="w-(--radix-select-trigger-width) bg-white [&_[data-radix-select-viewport]]:p-1.5">
                    <SelectItem value="__none__" className="py-2.5 pl-3 focus:bg-rez-cloud focus:text-black">Select</SelectItem>
                    {salutations.data?.map(({ label, value }) => (
                      <SelectItem key={value} value={value} className="py-2.5 pl-3 focus:bg-rez-cloud focus:text-black">{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          )}
          <Field label="First name" required error={e.firstName?.message}>
            <Input autoComplete="given-name" {...register("firstName")} />
          </Field>
          <Field label="Last name" required error={e.lastName?.message}>
            <Input autoComplete="family-name" {...register("lastName")} />
          </Field>
        </div>
      )}
      {mode === "signup" && audience === "realtor" && (
        <>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Field label="Firm name" required error={e.firm?.message}>
              <Input autoComplete="organization" {...register("firm")} />
            </Field>
            <Field label="Firm RERA ID" required error={e.reraId?.message} hint="e.g. A51800031614">
              <Input autoCapitalize="characters" {...register("reraId")} />
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <Field label="City" required error={e.city?.message}>
              <NativeSelect size="lg" {...register("city")}>
                <option value="">Choose city</option>
                {REALTOR_CITIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Member of" optional>
              <NativeSelect size="lg" {...register("association")}>
                <option value="">None</option>
                {ASSOCIATIONS.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </NativeSelect>
            </Field>
          </div>
        </>
      )}
      {mode === "signup" && (
        <Field label={audience === "realtor" ? "Work email" : "Email"} required={audience === "realtor"} optional={audience !== "realtor"} error={e.email?.message}>
          <Input type="email" autoComplete="email" {...register("email")} />
        </Field>
      )}
      <Field label="Mobile number" required error={e.phone?.message}
        className={mode === "signin" ? "gap-3 lg:gap-[1vw]" : undefined}
        labelClassName={mode === "signin" ? "text-sm lg:text-[clamp(14px,1.1vw,21px)]" : undefined}>
        <Controller
          control={control}
          name="phone"
          render={({ field }) => (
            <PhoneInput
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
              name={field.name}
              country={country}
              className={mode === "signup" ? "h-12 gap-1 border-[#191b20] pl-1 focus-within:border-black focus-within:ring-2 focus-within:ring-black/15 [&_button]:border-0 [&_button]:px-2 [&_img]:rounded-full" :
                "h-14 gap-1 border-2 border-[#191b20] pr-3 pl-1 focus-within:border-black focus-within:ring-2 focus-within:ring-black/15 sm:gap-2 lg:h-[clamp(56px,4.4vw,84px)] lg:pl-[.65vw] [&_button]:border-0 [&_button]:px-2 [&_img]:rounded-full lg:[&_button]:text-[clamp(15px,1.18vw,23px)] lg:[&_img]:size-[clamp(20px,1.56vw,30px)] lg:[&_input]:text-[clamp(16px,1.25vw,24px)]"}
              onCountryChange={(iso2) => {
                countryRef.current = iso2;
                setCountry(iso2);
                clearErrors("phone");
              }}
            />
          )}
        />
      </Field>
      {mode === "signup" && audience === "customer" && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <Field label="Password" required error={e.password?.message} hint="At least 6 characters">
            <PasswordInput autoComplete="new-password" {...register("password")} />
          </Field>
          <Field label="Confirm password" required error={e.confirmPassword?.message}>
            <PasswordInput autoComplete="new-password" {...register("confirmPassword")} />
          </Field>
        </div>
      )}
      {error && !(error instanceof ApiError && (error.fieldErrors?.phone || error.fieldErrors?.email)) ? <FormError>{errorMessage(error)}</FormError> : null}
      <Button type="submit" size="xl" disabled={pending} className={mode === "signup" ? "mt-1 border-[#111318] bg-[#111318] tracking-normal" : "mt-3 border-[#111318] bg-[#111318] tracking-normal lg:mt-[calc(2.2vw-14px)] lg:h-[clamp(54px,4.25vw,81px)] lg:gap-[1vw] lg:text-[clamp(16px,1.25vw,24px)]"}>
        {pending ? "Sending code…" : "Send OTP"}
        {!pending && <ArrowRight aria-hidden className="size-[1.1em]" />}
      </Button>
    </form>
  );
}

// Keep one accessible input for SMS autofill, paste and keyboard entry.
function LoginOtpInput({ code, onChange }: { code: string; onChange: (code: string) => void }) {
  return (
    <div className="group relative grid grid-cols-4 gap-3 lg:gap-[min(.94vw,18px)]">
      <OtpInput value={code} onChange={onChange} autoFocus className="absolute inset-0 z-10 size-full opacity-0" />
      {Array.from({ length: OTP_LENGTH }, (_, i) => (
        <span
          key={i}
          aria-hidden
          className={cn(
            "grid h-14 place-items-center rounded-2xl border border-rez-steel text-2xl font-semibold group-has-[[aria-invalid=true]]:border-destructive lg:h-[clamp(60px,5.33vw,102px)] lg:rounded-[min(1.25vw,24px)] lg:text-[clamp(24px,2vw,38px)]",
            i === Math.min(code.length, OTP_LENGTH - 1) && "group-focus-within:border-[#111318] group-focus-within:ring-1 group-focus-within:ring-[#111318]",
          )}
        >
          {code[i]}
        </span>
      ))}
    </div>
  );
}

type AuthCardProps = {
  mode: AuthMode;
};

/**
 * Next keeps visited pages mounted but hidden (cacheComponents → React Activity), state included.
 * After a sign-in the card holds "Signed in. Taking you to…", so signing out and opening the login
 * page again showed that stale message first. Once a sign-in has finished, hiding the page starts the
 * card afresh. Sign-up also starts fresh after leaving the page. An unfinished sign-in is preserved.
 */
export function AuthCard({ mode }: AuthCardProps) {
  const [run, setRun] = useState(0);
  const signedIn = useRef(false);
  // A layout-effect cleanup runs as Activity hides the page, before it can be shown again (Next's
  // "Preserving UI state" guide).
  useLayoutEffect(
    () => () => {
      if (mode !== "signup" && !signedIn.current) return;
      signedIn.current = false;
      setRun((r) => r + 1);
    },
    [mode],
  );
  return (
    <AuthCardFlow
      key={run}
      mode={mode}
      audience="customer"
      onSignedIn={() => {
        signedIn.current = true;
      }}
    />
  );
}

function AuthCardFlow({
  mode,
  audience,
  onSignedIn,
}: AuthCardProps & { audience: Audience; onSignedIn: () => void }) {
  const router = useRouter();
  const params = useSearchParams();
  const signIn = useSessionStore((s) => s.signIn);
  // As in the prototype the card has no seeker/owner picker: customers land in the seeker area unless the link
  // asks for the owner area (?as=owner), and the account page switches between the two.
  const customerRole: "seeker" | "owner" = params.get("as") === "owner" ? "owner" : "seeker";
  const [details, setDetails] = useState<DetailsValues | null>(null);
  const [code, setCode] = useState("");
  const verifying = useRef(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [done, setDone] = useState<Session | null>(null);

  const role: UserRole = audience === "realtor" ? "realtor" : customerRole;
  const flow = useOtpFlow((session) => {
    signIn(session);
    setDone(session);
    onSignedIn();
    router.replace(safeNext(params.get("next")) ?? landingFor(session.user.role));
  }, { purpose: mode === "signup" ? "signup" : "signin", role });

  // Customer sign-up: an existing number or email is reported on the form, before any OTP is sent.
  const checkNew = useMutation({
    mutationFn: (v: DetailsValues) => assertNewCustomer(v),
    onSuccess: (_, v) => flow.send.mutate(v.phone),
  });

  const resetFlow = () => {
    flow.changeNumber();
    setCode("");
    setCodeError(null);
  };

  const verify = (enteredCode = code) => {
    if (!details || verifying.current || flow.send.isPending) return;
    const parsed = otpCode.safeParse(enteredCode);
    if (!parsed.success) {
      setCodeError(parsed.error.issues[0].message);
      return;
    }
    setCodeError(null);
    verifying.current = true;
    flow.verify.mutate({ ...details, code: parsed.data, role, phone: details.phone }, {
      onSettled: () => { verifying.current = false; },
    });
  };

  // Shared by both OTP inputs: a complete code is verified straight away (no button press needed).
  const updateLoginCode = (value: string) => {
    if (verifying.current || flow.send.isPending || value === code) return;
    setCode(value);
    setCodeError(null);
    if (flow.verify.isError) flow.verify.reset();
    if (value.length === OTP_LENGTH) verify(value);
  };

  const verifyError =
    flow.verify.error instanceof ApiError ? (flow.verify.error.fieldErrors?.code ?? flow.verify.error.message) : flow.verify.error ? errorMessage(flow.verify.error) : null;

  const title = done
    ? mode === "signup"
      ? "You’re in."
      : "Welcome back."
    : flow.step === "otp"
      ? "Enter the OTP."
      : mode === "signup"
        ? "Sign up"
        : "Sign in";
  const subtitle =
    flow.step === "otp"
      ? `We’ve sent a ${OTP_LENGTH}-digit code to your mobile.`
      : mode === "signup"
        ? "Create your Rezide account."
        : audience === "realtor"
          ? "Log in to your realtor dashboard."
          : "Log in with your mobile number.";

  return (
    <div className={cn(
      "flex w-full flex-col bg-white",
      mode === "signin" ? "gap-7 lg:gap-[min(2.2vw,42px)]" : "gap-4",
    )}>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className={cn("leading-tight font-semibold tracking-[-0.01em]", mode === "signin" ? "text-[clamp(28px,8vw,44px)] lg:text-[min(3.5vw,67px)]" : "text-4xl lg:text-[clamp(36px,3vw,56px)]")}>{title}</h1>
        <p className="text-base text-rez-graphite" aria-live="polite">
          {subtitle}
        </p>
      </div>

      {done ? (
        <div role="status" className="flex items-center gap-3 rounded-2xl bg-rez-cloud p-4 text-[15px] font-semibold">
          <Icon name="check-circle" size={24} />
          Signed in. Taking you to {done.user.role === "realtor" ? "your dashboard" : "your account"}…
        </div>
      ) : flow.step === "phone" ? (
        <>
          {mode === "signup" && audience === "realtor" && (
            <p className="flex items-center gap-2.5 rounded-[14px] bg-[#f0e8de] px-4 py-3 text-sm leading-snug font-medium">
              <Icon name="clock" size={18} />
              Request a 14-day free trial, subject to verification.
            </p>
          )}
          <DetailsStep
            key={`${mode}-${audience}`}
            mode={mode}
            audience={audience}
            pending={checkNew.isPending || flow.send.isPending}
            error={checkNew.error ?? flow.send.error}
            onSubmit={(v) => {
              setDetails(v);
              if (mode === "signup" && audience === "customer") checkNew.mutate(v);
              else flow.send.mutate(v.phone);
            }}
          />
        </>
      ) : (
        <form
          noValidate
          className={mode === "signin" ? "flex flex-col gap-6 lg:gap-[min(2.2vw,42px)]" : "flex flex-col gap-3"}
          onSubmit={(e) => {
            e.preventDefault();
            verify(code);
          }}
        >
          <div className={cn("flex items-center text-sm text-rez-graphite", mode === "signin" ? "flex-wrap gap-x-3 gap-y-1 lg:text-[clamp(15px,1.17vw,22px)]" : "justify-between gap-2")}>
            <span>Sent to <span className={mode === "signin" ? "font-semibold text-black" : undefined}>{formatPhone(details?.phone ?? "")}</span></span>
            <button type="button" disabled={flow.verify.isPending || flow.send.isPending} onClick={resetFlow} className="font-semibold text-black underline underline-offset-[3px]">
              Change
            </button>
          </div>
          <Field label={`${OTP_LENGTH}-digit code`} required error={codeError ?? verifyError ?? undefined} labelClassName="sr-only">
            {mode === "signin" ? (
              <LoginOtpInput code={code} onChange={updateLoginCode} />
            ) : (
              <OtpInput value={code} onChange={updateLoginCode} autoFocus />
            )}
          </Field>
          <p className={mode === "signin" ? "order-last text-left text-sm text-rez-graphite lg:text-[clamp(15px,1.17vw,22px)]" : "text-center text-[13px] text-rez-graphite"}>
            Didn’t get it?{" "}
            {flow.secondsLeft > 0 ? (
              <span>Resend in 0:{String(flow.secondsLeft).padStart(2, "0")}</span>
            ) : (
              <button
                type="button"
                className="font-semibold text-black underline underline-offset-[3px] disabled:opacity-50"
                disabled={flow.send.isPending || flow.verify.isPending}
                onClick={() => details && flow.send.mutate(details.phone, {
                  onSuccess: () => {
                    setCode("");
                    setCodeError(null);
                    flow.verify.reset();
                  },
                })}
              >
                Resend OTP
              </button>
            )}
          </p>
          <Button type="submit" size="xl" disabled={flow.verify.isPending || flow.send.isPending} className={mode === "signin" ? "border-[#111318] bg-[#111318] tracking-normal lg:h-[clamp(54px,4.25vw,81px)] lg:gap-[1vw] lg:text-[clamp(16px,1.25vw,24px)]" : "tracking-[0.1em] uppercase"}>
            {flow.verify.isPending
              ? "Verifying…"
              : mode === "signup"
                ? audience === "realtor"
                  ? "Verify & start 14-day trial"
                  : "Verify & sign up"
                : "Verify & sign in"}
            {mode === "signin" && !flow.verify.isPending && <ArrowRight aria-hidden className="size-[1.1em]" />}
          </Button>
        </form>
      )}

      <p className={cn("text-center text-sm text-rez-graphite", mode === "signup" ? "pt-1" : "lg:text-[clamp(14px,1.08vw,21px)]")}>
        {mode === "signup" ? "Already have an account?" : "Don?t have an account?"}{" "}
        <Link
          href={`${mode === "signup" ? "/login" : "/signup"}${audience === "realtor" ? "?role=realtor" : ""}`}
          className="font-bold text-black underline underline-offset-[3px]"
        >
          {mode === "signup" ? "Sign in" : "Sign up"}
        </Link>
      </p>
    </div>
  );
}
