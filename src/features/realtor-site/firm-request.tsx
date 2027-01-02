"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, Camera, Clock3, FileText, House, Sparkles, Upload, Users } from "lucide-react";
import { useCallback, useState, type FormEvent, type ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import type { CountryIso2 } from "react-international-phone";
import { Logo } from "@/components/brand/logo";
import { dialCodeOf } from "@/components/common/country-code-select";
import { Field, FormError } from "@/components/common/form-field";
import { OtpInput } from "@/components/common/otp-input";
import { PhoneInput } from "@/components/common/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OTP_LENGTH } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { CalendlyBooking } from "./calendly";
import { CityField } from "./city-field";
import { TEAM_SIZES, firmDetailsSchema, type FirmDetailsValues } from "./enquiry";
import { FormSuccess } from "./form-success";
import { anyMobile, showMobile } from "./mobile";
import { REALTOR_PATHS } from "./paths";
import { sendRealtorEnquiry } from "./send-enquiry";
import { useMobileOtp } from "./use-mobile-otp";

const HIGHLIGHTS = [
  [Sparkles, "AI agents that actually work as a team"],
  [House, "List a property in under a minute"],
  [FileText, "Branded videos, brochures, flyers and posts with a tap"],
  [Upload, "Ready to upload for every social platform"],
  [Camera, "Leads that manage themselves"],
  [Users, "Co-broking matches with verified realtors"],
  [Clock3, "Your whole business at a glance"],
] as const;

const CARD = "w-full rounded-[20px] bg-white p-6 shadow-[0_10px_28px_rgba(0,0,0,0.14)] sm:p-8";
const CONTROL = "h-11 rounded-[12px] px-4 text-sm";
const SUBMIT = "h-11 w-full text-sm font-bold text-white uppercase";

/** Mobile number, then its OTP. Only checks the number: nobody is signed in. */
function VerifyMobile({ title, onVerified }: { title: string; onVerified: (mobile: string) => void }) {
  const [mobile, setMobile] = useState("");
  const [country, setCountry] = useState<CountryIso2>("in");
  const [mobileError, setMobileError] = useState<string>();
  const [code, setCode] = useState("");
  const flow = useMobileOtp(onVerified);

  const send = (event: FormEvent) => {
    event.preventDefault();
    const parsed = anyMobile.safeParse(country === "in" || !mobile ? mobile : `+${dialCodeOf(country)} ${mobile}`);
    setMobileError(parsed.success ? undefined : parsed.error.issues[0].message);
    if (parsed.success && !flow.send.isPending) flow.send.mutate(parsed.data);
  };
  const verify = (value: string) => {
    if (value.length === OTP_LENGTH && !flow.verify.isPending) flow.verify.mutate(value);
  };

  if (!flow.sentTo) {
    return (
      <form noValidate onSubmit={send} className="space-y-5">
        <h2 className="text-xl font-semibold">{title}</h2>
        <Field label="Mobile number" required error={mobileError ?? flow.send.error?.message}>
          <PhoneInput value={mobile} onChange={setMobile} country={country} onCountryChange={(next) => { setCountry(next); setMobileError(undefined); flow.send.reset(); }} />
        </Field>
        <Button type="submit" size="xl" disabled={flow.send.isPending} className="w-full tracking-[0.1em] uppercase">{flow.send.isPending ? "Please wait..." : "Send OTP"}</Button>
      </form>
    );
  }
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); verify(code); }} className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Verify mobile number</h2>
        <p className="mt-1 text-sm">
          {showMobile(flow.sentTo)}{" "}
          <button type="button" className="font-medium text-blue-600 hover:underline" onClick={() => { setCode(""); flow.changeNumber(); }}>Change</button>
        </p>
      </div>
      <Field label={`${OTP_LENGTH}-digit OTP`} required error={flow.verify.error?.message ?? flow.send.error?.message}>
        <OtpInput value={code} autoFocus onChange={(value) => { setCode(value); verify(value); }} />
      </Field>
      <Button type="submit" disabled={code.length !== OTP_LENGTH || flow.verify.isPending} className={SUBMIT}>{flow.verify.isPending ? "Verifying..." : "Verify OTP"}</Button>
      <p className="text-center text-sm">
        Didn’t get an OTP?{" "}
        <button type="button" disabled={flow.secondsLeft > 0 || flow.send.isPending} onClick={() => { setCode(""); flow.verify.reset(); flow.send.mutate(flow.sentTo); }} className="font-semibold text-blue-600 hover:underline disabled:text-[#6e7180] disabled:no-underline">
          {flow.secondsLeft > 0 ? `Resend in ${flow.secondsLeft}s` : "Resend OTP"}
        </button>
      </p>
    </form>
  );
}

function DetailsForm({ kind, mobile, onSent }: { kind: "demo" | "sales"; mobile: string; onSent: (values: FirmDetailsValues) => void }) {
  const form = useForm<FirmDetailsValues>({ resolver: zodResolver(firmDetailsSchema), defaultValues: { fullName: "", mobile, email: "", firmName: "", teamSize: "", city: "" }, mode: "onTouched" });
  const submit = useMutation({ mutationFn: (values: FirmDetailsValues) => sendRealtorEnquiry({ type: kind, ...values }), onSuccess: (_, values) => onSent(values) });
  const errors = form.formState.errors;
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => { if (!submit.isPending) submit.mutate(values); })}>
      <div>
        <h1 className="text-xl font-semibold">{kind === "sales" ? "Talk to our sales team" : "Registration for Demo"}</h1>
        <p className="mt-1 text-xs leading-4 text-[#6e7180]">{kind === "sales" ? "Tell us a little about your firm, and we will call you to plan a custom setup that fits your team." : "Live demos are subject to availability."}</p>
      </div>
      <Field label="Full name" required error={errors.fullName?.message}><Input {...form.register("fullName")} placeholder="Full name" autoComplete="name" maxLength={100} className={CONTROL} /></Field>
      {/* The number just verified. */}
      <Field label="Mobile number"><Input value={showMobile(mobile)} readOnly className={cn(CONTROL, "bg-rez-cloud")} /></Field>
      <Field label="Work email" required error={errors.email?.message}><Input {...form.register("email")} type="email" placeholder="Work email" autoComplete="email" maxLength={254} className={CONTROL} /></Field>
      <Field label="Firm name" required error={errors.firmName?.message}><Input {...form.register("firmName")} placeholder="Firm name" autoComplete="organization" maxLength={100} className={CONTROL} /></Field>
      <Controller
        control={form.control}
        name="teamSize"
        render={({ field }) => (
          <Select value={field.value} onValueChange={(size) => { field.onChange(size); void form.trigger("teamSize"); }}>
            <Field label="Team size" required error={errors.teamSize?.message}>
              <SelectTrigger ref={field.ref} className="w-full rounded-[12px] border-[#d3d6e0] bg-white px-4 text-sm font-medium data-placeholder:font-normal data-placeholder:text-[#767a88] data-[size=default]:h-11">
                <SelectValue placeholder="Select team size" />
              </SelectTrigger>
            </Field>
            <SelectContent position="popper" className="w-(--radix-select-trigger-width) rounded-[12px] bg-white">
              {TEAM_SIZES.map((size) => <SelectItem key={size} value={size} className="py-2 pl-3 focus:bg-rez-cloud focus:text-black">{size}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      />
      <Field label="Operating in" required error={errors.city?.message}>
        <Controller control={form.control} name="city" render={({ field }) => <CityField value={field.value} onChange={(city) => { field.onChange(city); void form.trigger("city"); }} className="h-11 rounded-[12px]" />} />
      </Field>
      {submit.isError && <FormError>{submit.error.message}</FormError>}
      <Button type="submit" disabled={submit.isPending} className={SUBMIT}>{submit.isPending ? "Please wait..." : kind === "sales" ? "Request a call" : "Request a demo"}</Button>
    </form>
  );
}

/**
 * Schedule demo and Contact sales: verify the mobile, then the firm's details. A demo request is saved first and then a
 * time is picked in Calendly, so the request reaches the team even if no time is picked.
 */
export function FirmRequest({ kind, intro, children }: { kind: "demo" | "sales"; intro: string; /** Below the first step only. */ children?: ReactNode }) {
  const [mobile, setMobile] = useState("");
  const [sent, setSent] = useState<FirmDetailsValues | null>(null);
  const [booked, setBooked] = useState(false);
  const onBooked = useCallback(() => setBooked(true), []);

  if (kind === "demo" && sent && !booked) return <CalendlyBooking name={sent.fullName} email={sent.email} onBooked={onBooked} />;

  const brand = (
    <div className={cn(mobile && "text-center")}>
      <Link href={REALTOR_PATHS.home} aria-label="Rezide for realtors" className="inline-block"><Logo height={27} /></Link>
      <p className="mt-2 text-sm font-medium sm:text-lg">Powering India’s Leading Realtors</p>
    </div>
  );
  if (!mobile) {
    return (
      <div className="mx-auto w-full max-w-[1240px] px-4 py-8 sm:px-8">
        {brand}
        <div className="mt-8 grid grid-cols-1 items-center gap-10 sm:mt-14 xl:grid-cols-[minmax(0,1fr)_500px] xl:gap-24">
          <section>
            <p className="text-[11px] font-semibold tracking-[0.04em] text-[#6e7180] uppercase">For realtors</p>
            <h1 className="mt-1 text-[30px] leading-8 font-semibold sm:text-[40px] sm:leading-10">Run your real estate business.</h1>
            <p className="mt-3 max-w-[560px] text-sm leading-6 text-[#4f5563] sm:text-base">{intro}</p>
            <ul className="mt-6 space-y-3.5 text-sm leading-5 text-[#4f5563]">
              {HIGHLIGHTS.map(([Icon, text]) => (
                <li key={text} className="flex items-center gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full border border-[#c8ccd6] bg-white"><Icon className="size-4" strokeWidth={1.8} aria-hidden /></span>
                  {text}
                </li>
              ))}
            </ul>
          </section>
          <div className={cn(CARD, "mx-auto max-w-[420px] xl:max-w-none")}>
            <VerifyMobile title={kind === "sales" ? "Talk to our sales team" : "Register for Demo"} onVerified={setMobile} />
          </div>
        </div>
        {children}
      </div>
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-[500px] flex-col gap-8 px-4 py-8 sm:py-14">
      {brand}
      <div className={CARD}>
        {sent ? (
          <>
            <FormSuccess title={kind === "sales" ? "Request Submitted" : "Demo Scheduled"}>
              {kind === "sales" ? "Our sales team will call you soon to understand your needs and walk you through the next steps." : "You’ll get the meeting details on your email."}
            </FormSuccess>
            <Button asChild className={cn(SUBMIT, "mt-4 h-12")}><Link href={REALTOR_PATHS.pricing}>{kind === "sales" ? "Explore other plans" : "Explore plans"} <ArrowRight aria-hidden /></Link></Button>
          </>
        ) : (
          <DetailsForm kind={kind} mobile={mobile} onSent={setSent} />
        )}
      </div>
    </div>
  );
}
