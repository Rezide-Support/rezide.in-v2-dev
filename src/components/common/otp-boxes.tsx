"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { OTP_LENGTH } from "@/lib/constants";

/** rezide.in's four OTP boxes. */
export function OtpBoxes({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const boxes = useRef<(HTMLInputElement | null)[]>([]);
  const set = (i: number, digit: string) => {
    const next = value.padEnd(OTP_LENGTH, " ").split("");
    next[i] = digit || " ";
    onChange(next.join("").trimEnd());
  };
  const onKey = (i: number) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !value[i] && i > 0) boxes.current[i - 1]?.focus();
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const digits = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!digits) return;
    e.preventDefault();
    onChange(digits);
    boxes.current[Math.min(digits.length, OTP_LENGTH - 1)]?.focus();
  };
  return (
    <div className="mt-2 flex justify-center gap-3" role="group" aria-label={`${OTP_LENGTH}-digit OTP`}>
      {Array.from({ length: OTP_LENGTH }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            boxes.current[i] = el;
          }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          autoFocus={i === 0}
          aria-label={`Digit ${i + 1}`}
          value={value[i]?.trim() ?? ""}
          onKeyDown={onKey(i)}
          onPaste={onPaste}
          onChange={(e) => {
            const digit = e.target.value.replace(/\D/g, "").slice(-1);
            set(i, digit);
            if (digit && i < OTP_LENGTH - 1) boxes.current[i + 1]?.focus();
          }}
          className="size-[50px] border border-[#D6DBE3] text-center font-semibold text-black outline-none focus:border-black"
        />
      ))}
    </div>
  );
}
