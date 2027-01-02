"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2 } from "lucide-react";
import { type CountryIso2 } from "react-international-phone";
import { toast } from "sonner";
import { Field, FormError } from "@/components/common/form-field";
import { COUNTRIES, dialCodeOf } from "@/components/common/country-code-select";
import { PhoneInput } from "@/components/common/phone-input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/api/client";
import { personName } from "@/lib/validation";
import { sendBrokerEnquiry } from "@/services/mutations";
import { useSession } from "@/stores/session";
import { PROPERTY_INTENTS, type LeadListing } from "./lead-options";

const schema = z.object({
  fname: personName("full name"),
  country: z.string(),
  phone: z.string().regex(/^\d{4,14}$/, "Enter a valid phone number."),
  interest: z.enum(PROPERTY_INTENTS, { error: "Select your interest." }),
}).superRefine((value, ctx) => {
  if (value.country === "in" && !/^[6-9]\d{9}$/.test(value.phone)) {
    ctx.addIssue({ code: "custom", path: ["phone"], message: "Enter a valid 10-digit mobile number." });
  }
  if ((dialCodeOf(value.country as CountryIso2) + value.phone).length > 15) {
    ctx.addIssue({ code: "custom", path: ["phone"], message: "Enter a valid phone number." });
  }
});
type Values = z.infer<typeof schema>;
const inputClass = "h-10 rounded-[6px] border-rez-smoke bg-white px-3 text-sm placeholder:text-rez-graphite";

export function BrokerEnquiryForm({ listing, defaultIntent = "" }: { listing?: LeadListing; defaultIntent?: string }) {
  const { session } = useSession();
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const sending = useRef(false);
  const visit = useRef(0);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { fname: "", phone: "", country: "in", interest: defaultIntent as Values["interest"] }, mode: "onTouched" });
  const { register, control, handleSubmit, getValues, setValue, reset, formState: { errors } } = form;
  const country = useWatch({ control, name: "country" }) as CountryIso2;
  useLayoutEffect(() => {
    const clearResult = () => {
      visit.current += 1;
      setSent(false);
      setError("");
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) clearResult();
    };
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      // Next.js Activity preserves state but runs effect cleanup on navigation.
      clearResult();
    };
  }, []);
  useEffect(() => {
    if (!session) return;
    if (!getValues("fname")) setValue("fname", `${session.user.firstName ?? ""} ${session.user.lastName ?? ""}`.trim());
    if (!getValues("phone")) {
      const raw = session.user.phone.replace(/\D/g, "");
      const international = session.user.phone.startsWith("+");
      const match = international ? [...COUNTRIES].sort((a, b) => b.dialCode.length - a.dialCode.length).find(c => raw.startsWith(c.dialCode)) : undefined;
      setValue("country", match?.iso2 ?? "in");
      setValue("phone", match ? raw.slice(match.dialCode.length) : raw.length === 12 && raw.startsWith("91") ? raw.slice(2) : raw);
    }
  }, [session, getValues, setValue]);

  async function submit(values: Values) {
    if (sending.current) return;
    if (!listing?.id || !listing.firmId || !listing.brokerId) { setError("Broker details are unavailable right now. Please try again."); return; }
    sending.current = true;
    const submittedVisit = visit.current;
    setPending(true);
    setError("");
    try {
      const enquiryType = values.interest === PROPERTY_INTENTS[0] ? "I would like to request the price for this property" : values.interest === "I want to visit the property" ? " I want to visit the property" : values.interest;
      const result = await sendBrokerEnquiry({ name: values.fname, phone: `+${dialCodeOf(values.country as CountryIso2)}${values.phone}`, firmId: listing.firmId, brokerId: listing.brokerId, listingId: listing.id, enquiryType });
      reset({ ...getValues(), interest: "" as Values["interest"] });
      if (visit.current !== submittedVisit) return;
      setSent(true);
      if (result.message) toast.success(result.message);
    } catch (reason) { if (visit.current === submittedVisit) setError(errorMessage(reason)); }
    finally { sending.current = false; setPending(false); }
  }

  if (sent) return <div role="status" className="flex flex-col items-center gap-5 px-2 py-10 text-center">
    <CheckCircle2 aria-hidden className="size-16 text-[#16a34a]" strokeWidth={1.8} />
    <h3 className="text-xl font-semibold leading-snug">Request sent<br />successfully</h3>
    <p className="text-sm leading-relaxed text-rez-graphite">Thank you for your request. The broker will contact you shortly.</p>
    <Button variant="outline" className="mt-2 rounded-lg" onClick={() => {
      setError("");
      setSent(false);
    }}>Send another request</Button>
  </div>;

  return <form noValidate onSubmit={event => { void handleSubmit(submit)(event); }} className="flex flex-col gap-4 [--spacing:0.25rem] [--text-sm:0.875rem]">
    <Field label="Full name" required error={errors.fname?.message} labelClassName="sr-only">
      <Input {...register("fname")} autoComplete="name" placeholder="Full name" className={inputClass} disabled={pending} />
    </Field>
    <Field label="Phone" required error={errors.phone?.message} labelClassName="sr-only">
      <Controller name="phone" control={control} render={({ field }) => <PhoneInput {...field} country={country} onCountryChange={value => { setValue("country", value); setValue("phone", ""); }} disabled={pending} className="h-10 rounded-[6px] border-rez-smoke bg-white [&_button[data-size=default]]:h-8 [&_input]:text-sm" />} />
    </Field>
    <Field label="Interest" required error={errors.interest?.message} labelClassName="sr-only">
      <Controller name="interest" control={control} render={({ field }) => <Select name={field.name} value={field.value} onValueChange={field.onChange} disabled={pending}>
        <SelectTrigger aria-label="Interest" aria-invalid={!!errors.interest} ref={field.ref} onBlur={field.onBlur} className="h-10 w-full rounded-[6px] border-rez-smoke bg-white px-3 text-sm data-[size=default]:h-10"><SelectValue placeholder="Select interest" /></SelectTrigger>
        <SelectContent position="popper" align="start" className="z-[70] w-[var(--radix-select-trigger-width)] rounded-lg border border-rez-smoke bg-white [--spacing:0.25rem]">
          <SelectGroup className="p-1.5">
            {PROPERTY_INTENTS.map(option => <SelectItem key={option} value={option} className="min-h-9 rounded-md py-2 pr-8 pl-3 text-sm whitespace-normal data-highlighted:bg-rez-cloud">{option}</SelectItem>)}
          </SelectGroup>
        </SelectContent>
      </Select>} />
    </Field>
    {error && <FormError>{error}</FormError>}
    <Button type="submit" variant="outline" disabled={pending} className="mx-auto mt-3 h-9 rounded-[6px] px-6 text-xs">{pending ? "Sending…" : "Submit"}</Button>
  </form>;
}
