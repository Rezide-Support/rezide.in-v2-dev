"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** A video with a large play button over it until it first plays. */
export function AiRVideo({ label, className, ...props }: { label: string; className?: string; muted?: boolean; loop?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  return (
    <>
      <video ref={video} {...props} onPlay={() => setStarted(true)} className={cn("size-full object-cover", className)} src="/images/realtor-corner/ai-r-sample.mp4" playsInline controls preload="metadata" aria-label={label} />
      {!started && (
        <button type="button" aria-label={`Play: ${label}`} onClick={() => void video.current?.play()} className="absolute top-1/2 left-1/2 size-12 -translate-1/2">
          <Image src="/images/realtor-corner/play-btn.png" alt="" width={48} height={48} />
        </button>
      )}
    </>
  );
}
