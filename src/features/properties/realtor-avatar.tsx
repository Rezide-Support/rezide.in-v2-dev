"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { PLACEHOLDER_IMAGE } from "@/services/property-mapper";

export function RealtorAvatar({ name, photo, className }: { name: string; photo?: string; className?: string }) {
  const [failedSrc, setFailedSrc] = useState("");
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase() || "R";

  return <div className={cn("relative size-11 shrink-0 overflow-hidden rounded-full bg-rez-cloud", className)}>
    {photo && photo !== PLACEHOLDER_IMAGE && failedSrc !== photo
      ? <Image src={photo} alt={`${name} profile`} fill unoptimized sizes="44px" className="object-cover object-top" onError={() => setFailedSrc(photo)} />
      : <span aria-label={`${name}: no photo`} className="flex size-full items-center justify-center text-xs font-semibold text-rez-graphite">{initials}</span>}
  </div>;
}
