"use client";

import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";

type Action = "send" | "resend" | "verify";

async function otpRequest(action: Action, body: { mobileNumber: string; otp?: string }) {
  const failed = "Something went wrong. Please try again.";
  const response = await fetch(`/api/realtor-corner/otp/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error(failed);
  });
  const reply = (await response.json().catch(() => null)) as { success?: boolean; message?: string; resendInSeconds?: number } | null;
  if (!response.ok || reply?.success !== true) throw new Error(reply?.message || failed);
  return reply;
}

/** Checks a mobile number with Broker Corner's OTP API (see app/api/realtor-corner/otp). Nobody is signed in. */
export function useMobileOtp(onVerified: (mobile: string) => void) {
  const [sentTo, setSentTo] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const send = useMutation({
    // The same number again is a resend.
    mutationFn: (mobile: string) => otpRequest(mobile === sentTo ? "resend" : "send", { mobileNumber: mobile }),
    onSuccess: (reply, mobile) => {
      setSentTo(mobile);
      setSecondsLeft(reply.resendInSeconds ?? 30);
    },
  });
  const verify = useMutation({
    mutationFn: (otp: string) => otpRequest("verify", { mobileNumber: sentTo, otp }),
    onSuccess: () => onVerified(sentTo),
  });

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  return {
    /** The number the code went to; "" before one is sent. */
    sentTo,
    secondsLeft,
    send,
    verify,
    changeNumber: () => {
      setSentTo("");
      setSecondsLeft(0);
      send.reset();
      verify.reset();
    },
  };
}
