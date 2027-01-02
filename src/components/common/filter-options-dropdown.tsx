"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type FilterOption = { value: string; label: string };
/**
 * Options mount on open and are revealed in batches of ten inside the menu.
 * `triggerClassName` resizes the button to sit with its neighbours (e.g. pill-sized beside filter chips).
 */
export function FilterOptionsDropdown({ label, options, selected, onToggle, onOpenChange, loading, failed, onRetry, empty = "No options available.", description, single = false, selectedLabel, triggerClassName }: {
  label: string; options: FilterOption[]; selected: string[]; onToggle: (value: string) => void;
  onOpenChange?: (open: boolean) => void; loading?: boolean; failed?: boolean; onRetry?: () => void;
  empty?: string; description?: string; single?: boolean; selectedLabel?: string; triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(10);
  const changeOpen = (next: boolean) => {
    setOpen(next); setSearch(""); setLimit(10); onOpenChange?.(next);
  };
  const matches = options.filter(option => option.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const picked = options.filter(option => selected.includes(option.value));
  return <Popover open={open} onOpenChange={changeOpen}>
    <PopoverTrigger asChild>
      <button type="button" aria-label={label} className={cn("flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-rez-smoke bg-white px-3.5 py-2.5 text-left text-sm text-black shadow-none hover:border-black focus-visible:outline-2 focus-visible:outline-rez-mocaccino data-[state=open]:border-rez-mocaccino", triggerClassName)}>
        <span className="min-w-0"><span className="block font-medium">{single ? picked[0]?.label ?? selectedLabel ?? label : label}</span>{!single && selected.length > 0 && <span className="mt-0.5 block truncate text-xs text-rez-graphite">{picked.length ? picked.map(option => option.label).join(", ") : `${selected.length} selected`}</span>}</span>
        <ChevronDown className="size-4 shrink-0 text-rez-graphite" />
      </button>
    </PopoverTrigger>
    <PopoverContent align="start" sideOffset={6} collisionPadding={12} className="z-[80] w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-2rem)] gap-0 rounded-xl border border-rez-smoke bg-white p-1.5 text-black shadow-rez-lg ring-0">
      {description && <p className="px-3 py-2 text-xs text-rez-graphite">{description}</p>}
      {!single && <input type="search" aria-label={`Search ${label}`} placeholder="Search options..." value={search} onChange={event => { setSearch(event.target.value); setLimit(10); }} className="mb-1.5 h-10 w-full rounded-lg border border-rez-smoke bg-white px-3 text-sm outline-none focus:border-rez-mocaccino" />}
      {/* One choice (`single`): a plain list of radio rows, the chosen one highlighted. Several: checkbox rows. */}
      <div role={single ? "radiogroup" : "group"} aria-label={`${label} options`} className="flex max-h-[240px] flex-col gap-1.5 overflow-y-auto overscroll-contain py-1.5" onScroll={event => {
        const node = event.currentTarget;
        if (node.scrollHeight - node.scrollTop - node.clientHeight < 40) setLimit(current => Math.min(current + 10, matches.length));
      }}>
        {loading && <p role="status" className="px-3 py-3 text-sm text-rez-graphite">Loading options...</p>}
        {failed ? <p role="alert" className="px-3 py-3 text-sm">Couldn&apos;t load options. <button type="button" onClick={onRetry} className="underline">Try again</button></p> : !loading && !matches.length ? <p className="px-3 py-3 text-sm text-rez-graphite">{search ? "No matching options." : empty}</p> : null}
        {!failed && matches.slice(0, limit).map(option => {
          const checked = selected.includes(option.value);
          return <button type="button" role={single ? "radio" : "checkbox"} aria-checked={checked} key={option.value} onClick={() => { onToggle(option.value); if (single) changeOpen(false); }} className={cn("flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-rez-cloud focus-visible:bg-rez-cloud focus-visible:outline-none aria-checked:bg-rez-cream", single && "aria-checked:font-semibold")}>
            {!single && <span aria-hidden className="flex size-4 shrink-0 items-center justify-center rounded border border-rez-smoke">{checked && <Check className="size-3" />}</span>}
            <span className="break-words">{option.label}</span>
          </button>;
        })}
      </div>
    </PopoverContent>
  </Popover>;
}
