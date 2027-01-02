"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Controller, useForm } from "react-hook-form";
import { Field, FormError } from "@/components/common/form-field";
import { PhoneInput } from "@/components/common/phone-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { callbackSchema, type CallbackValues } from "./enquiry";
import { FormSuccess } from "./form-success";
import { sendRealtorEnquiry } from "./send-enquiry";

const CONTROL = "h-11 text-sm";

export function CallbackForm() {
  const form = useForm<CallbackValues>({ resolver: zodResolver(callbackSchema), defaultValues: { fullName: "", mobile: "", email: "", firmName: "", message: "" }, mode: "onTouched" });
  const submit = useMutation({ mutationFn: (values: CallbackValues) => sendRealtorEnquiry({ type: "callback", ...values }) });
  const errors = form.formState.errors;

  if (submit.isSuccess) {
    return <FormSuccess title="Request submitted successfully">Your request has been successfully submitted. Our team will reach out to you shortly.</FormSuccess>;
  }
  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit((values) => { if (!submit.isPending) submit.mutate(values); })}>
      <Field label="Full name" required error={errors.fullName?.message}><Input {...form.register("fullName")} placeholder="Full name" autoComplete="name" maxLength={100} className={CONTROL} /></Field>
      <Field label="Mobile number" required error={errors.mobile?.message}>
        <Controller control={form.control} name="mobile" render={({ field }) => <PhoneInput {...field} className="h-11" />} />
      </Field>
      <Field label="Email" error={errors.email?.message}><Input {...form.register("email")} type="email" placeholder="Email" autoComplete="email" maxLength={254} className={CONTROL} /></Field>
      <Field label="Firm name" error={errors.firmName?.message}><Input {...form.register("firmName")} placeholder="Firm name" autoComplete="organization" maxLength={100} className={CONTROL} /></Field>
      <Field label="Message" error={errors.message?.message}><Input {...form.register("message")} placeholder="Message (optional)" autoComplete="off" maxLength={500} className={CONTROL} /></Field>
      {submit.isError && <FormError>{submit.error.message}</FormError>}
      <Button type="submit" disabled={submit.isPending} className="h-11 w-full text-xs text-white uppercase">{submit.isPending ? "Submitting..." : "Request callback"}</Button>
    </form>
  );
}
