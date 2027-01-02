import Image from "next/image";

/** NAR-India's logo without its tagline, or its mark alone (`compact`). */
export function NarLogo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return compact ? (
    <Image src="/images/realtor-corner/nar-india-mark.png" alt="" width={113} height={128} className={className} />
  ) : (
    <Image src="/images/realtor-corner/nar-india-logo.png" alt="National Association of Realtors – India" width={563} height={200} className={className} />
  );
}
