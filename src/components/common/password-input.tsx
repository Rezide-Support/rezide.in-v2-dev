"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Password field with a show/hide button. Takes the same props as Input, so it works inside Field and with register(). */
export function PasswordInput({ className, ...props }: Omit<ComponentProps<typeof Input>, "type">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      {/* Edge draws its own reveal button; hidden so there is only one. */}
      <Input {...props} type={visible ? "text" : "password"} className={cn("pr-12 [&::-ms-reveal]:hidden", className)} />
      <button
        type="button"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-controls={props.id}
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-full text-rez-graphite outline-none hover:text-black focus-visible:ring-2 focus-visible:ring-black/30"
      >
        <Icon aria-hidden className="size-[18px]" />
      </button>
    </div>
  );
}
