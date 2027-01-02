import { Check } from "lucide-react";
import type { ReactNode } from "react";

export function FormSuccess({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center py-4 text-center">
      <span className="mb-5 grid size-16 place-items-center rounded-full bg-[#0acb58] text-white"><Check className="size-9" strokeWidth={3} aria-hidden /></span>
      <h2 className="text-2xl leading-7 font-semibold">{title}</h2>
      <p className="mt-3 max-w-[290px] text-sm leading-5 text-[#6e7180]">{children}</p>
    </div>
  );
}
