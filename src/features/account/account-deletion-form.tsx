"use client";

import { useRef, useState, type FormEvent } from "react";
import type { CountryIso2 } from "react-international-phone";
import { dialCodeOf } from "@/components/common/country-code-select";
import { Field, FormError } from "@/components/common/form-field";
import { OtpBoxes } from "@/components/common/otp-boxes";
import { PhoneInput } from "@/components/common/phone-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OTP_LENGTH } from "@/lib/constants";
import { otpCode } from "@/lib/validation";

type DeletionRequest = { name: string; mobile: string; email: string; type: "user" | "broker"; firm_name: string };
type FormValues = Omit<DeletionRequest, "type"> & { type: DeletionRequest["type"] | "" };
const blank: FormValues = { name: "", mobile: "", email: "", type: "", firm_name: "" };
const labelClass = "text-sm leading-5 font-medium";
const inputClass = "h-9 rounded-md border-[#dedee0] px-3 text-base font-normal shadow-xs sm:text-sm";

/** Use the existing same-origin /v1/admin rewrite for all three steps. */
async function request(path: string, failure: string, payload?: DeletionRequest) {
  const response = await fetch(`/v1/admin/user/user/${path}`, {
    cache: "no-store",
    ...(payload && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
  }).catch(() => { throw new Error(failure); });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.success === false || body?.verified === false || body?.error) {
    const message = [body?.error, body?.message].find((value) => typeof value === "string" && value.trim());
    throw new Error(message || failure);
  }
}

export function AccountDeletionForm() {
  const [values, setValues] = useState(blank);
  const [country, setCountry] = useState<CountryIso2>("in");
  const [snapshot, setSnapshot] = useState<DeletionRequest | null>(null);
  const [code, setCode] = useState("");
  const [verified, setVerified] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const update = <K extends keyof DeletionRequest>(key: K, value: DeletionRequest[K]) =>
    setValues((previous) => ({ ...previous, [key]: value }));

  const run = async (action: () => Promise<void>, onError: (message: string) => void) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    onError("");
    try {
      await action();
    } catch (error) {
      onError(error instanceof Error ? error.message : "Please try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (snapshot || submitted) return;
    if (values.name.trim().length < 2) return setFormError("Enter a name with at least two characters.");
    if (!values.mobile) return setFormError("Enter your mobile number.");
    const payload: DeletionRequest = {
      ...values,
      type: values.type || "user",
      name: values.name.trim(),
      mobile: `+${dialCodeOf(country)}${values.mobile}`,
      email: values.email.trim(),
      firm_name: values.type === "broker" ? values.firm_name.trim() : "",
    };
    void run(async () => {
      const failure = "Unable to send the verification code. Please try again.";
      await request(`send/sms/otp/${encodeURIComponent(payload.mobile)}`, failure);
      setCode("");
      setVerified(false);
      setDialogError("");
      setSnapshot(payload);
    }, setFormError);
  }

  function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!snapshot || inFlight.current) return;
    const parsed = otpCode.safeParse(code);
    if (!verified && !parsed.success) return setDialogError(`Enter the ${OTP_LENGTH}-digit code.`);
    void run(async () => {
      if (!verified && parsed.success) {
        const phone = encodeURIComponent(snapshot.mobile);
        await request(`verify/sms/${encodeURIComponent(parsed.data)}?phone=${phone}`, "Unable to verify the code. Please try again.");
        setVerified(true);
      }
      await request("request/user/delete", "Unable to submit the deletion request. Please try again.", snapshot);
      setSnapshot(null);
      setValues(blank);
      setCountry("in");
      setCode("");
      setSubmitted(true);
    }, setDialogError);
  }

  return (
    <>
      <form onSubmit={submit} className="mx-auto w-full max-w-[350px] rounded-xl border border-[#dedee0] bg-white p-6 shadow-sm">
        <fieldset disabled={busy || !!snapshot} className="flex min-w-0 flex-col gap-3">
          <Field label="Name" labelClassName={labelClass}>
            <Input className={inputClass} placeholder="Enter name" autoComplete="name" required minLength={2} value={values.name} onChange={(event) => update("name", event.target.value)} />
          </Field>
          <Field label="Mobile" labelClassName={labelClass}>
            <PhoneInput className="h-[42px] rounded-md border-[#dedee0] pl-0 shadow-xs [&_input]:font-normal sm:[&_input]:text-sm" placeholder="" dialCodeAfterPicker required value={values.mobile} onChange={(value) => update("mobile", value)} country={country} onCountryChange={setCountry} />
          </Field>
          <Field label="Email" labelClassName={labelClass}>
            <Input className={inputClass} placeholder="Enter email ID" type="email" autoComplete="email" required value={values.email} onChange={(event) => update("email", event.target.value)} />
          </Field>
          <Select value={values.type} disabled={busy || !!snapshot} onValueChange={(value) => update("type", value === "broker" ? "broker" : "user")}>
            <Field label="Type" labelClassName={labelClass}>
              <SelectTrigger className="w-full rounded-md border-[#dedee0] px-3 shadow-xs data-[size=default]:h-9 data-placeholder:text-black focus-visible:border-black focus-visible:ring-1 focus-visible:ring-black">
                <SelectValue placeholder="Select" />
              </SelectTrigger>
            </Field>
            <SelectContent position="popper" className="w-(--radix-select-trigger-width) bg-white [&_[data-radix-select-viewport]]:p-1">
              <SelectItem value="user" className="px-2 py-1.5 [&>span:first-child]:hidden">User</SelectItem>
              <SelectItem value="broker" className="px-2 py-1.5 [&>span:first-child]:hidden">Broker</SelectItem>
            </SelectContent>
          </Select>
          {values.type === "broker" && (
            <Field label="Firm name" labelClassName={labelClass}>
              <Input className={inputClass} placeholder="Enter firm name" autoComplete="organization" value={values.firm_name} onChange={(event) => update("firm_name", event.target.value)} />
            </Field>
          )}
          <FormError>{formError}</FormError>
          <Button type="submit" className="mt-3 h-9 rounded-md bg-[#18181b] shadow-sm hover:bg-black">{busy && !snapshot ? "Sending code…" : "Submit"}</Button>
        </fieldset>
      </form>
      <Dialog open={!!snapshot} onOpenChange={(open) => { if (!open && !inFlight.current) setSnapshot(null); }}>
        <DialogContent showCloseButton={!busy}>
          <DialogHeader>
            <DialogTitle>Verify details</DialogTitle>
            <DialogDescription>Enter the code sent to {snapshot?.mobile}.</DialogDescription>
          </DialogHeader>
          <form onSubmit={verify} className="flex flex-col gap-4">
            {!verified && (
              <fieldset disabled={busy}>
                <OtpBoxes value={code} onChange={setCode} />
              </fieldset>
            )}
            <FormError>{dialogError}</FormError>
            <Button type="submit" disabled={busy}>{busy ? "Please wait…" : verified ? "Retry submission" : "Verify"}</Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={submitted} onOpenChange={setSubmitted}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request successfully submitted!</DialogTitle>
            <DialogDescription>Your account deletion request has been submitted.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </>
  );
}
