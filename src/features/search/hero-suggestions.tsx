import type { ReactNode } from "react";
import { Icon } from "@/components/brand/icon";
import { cn } from "@/lib/utils";

const PANEL = "absolute top-full inset-x-0 z-30 mt-3 overflow-hidden rounded-[20px] border border-rez-smoke bg-white text-black shadow-rez-lg";

type SuggestionRow = {
  key: string;
  name: string;
  detail: string;
  person?: boolean;
};

export function HeroSuggestions({ id, items, active, onPick, onHighlight, status }: {
  id: string;
  items: SuggestionRow[];
  active: number;
  onPick: (index: number) => void;
  onHighlight?: (index: number) => void;
  status?: ReactNode;
}) {
  if (items.length === 0) {
    return status ? <div className={cn(PANEL, "px-[18px] py-3 text-sm")} role="status">{status}</div> : null;
  }

  return (
    <div className={PANEL}>
      <ul id={id} role="listbox" aria-label="Suggestions" className="my-1 mr-1 max-h-[min(360px,50dvh)] overflow-y-auto [scrollbar-color:#e1e1e6_transparent] [scrollbar-width:thin]">
        {items.map((item, index) => (
          <li
            key={item.key}
            id={`${id}-${index}`}
            role="option"
            aria-selected={index === active}
            onMouseDown={(event) => event.preventDefault()}
            onMouseMove={onHighlight && (() => onHighlight(index))}
            onClick={() => onPick(index)}
            className={cn(
              "flex cursor-pointer items-center gap-3 border-b border-rez-smoke px-[18px] py-3 last:border-b-0 hover:bg-rez-cloud max-sm:grid max-sm:grid-cols-[auto_minmax(0,1fr)] max-sm:gap-y-0.5",
              index === active && "bg-rez-cloud",
            )}
          >
            <Icon name={item.person ? "user" : "map-pin"} size={16} className="shrink-0 text-rez-graphite" />
            <span className="min-w-0 flex-1 text-[max(12px,calc(15px*var(--property-type-scale,1)))] font-medium max-sm:wrap-anywhere sm:truncate">{item.name}</span>
            {item.detail && <span className="min-w-0 shrink-0 truncate text-xs text-rez-graphite max-sm:col-start-2 sm:max-w-[45%]">{item.detail}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
