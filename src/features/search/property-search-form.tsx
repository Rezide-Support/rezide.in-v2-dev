"use client";

import { useId, useState, type FormEvent, type KeyboardEvent } from "react";
import { Icon } from "@/components/brand/icon";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SearchSuggestion, SuggestionKind } from "@/services/locations";
import { useSearchText, type SearchTextStore } from "./search-text-store";
import { useSearchSuggestions, type SuggestionCheck } from "./use-search-suggestions";

const PROPERTY_SUGGESTION_KINDS = ["locality", "subRegion", "project", "developer"] as const satisfies readonly SuggestionKind[];

/**
 * The properties page's search box with its suggestions: the bar above the list, or the pill over
 * the map. A component of its own so typing re-renders only this box, not the results
 * (performance audit PERF-72).
 */
export function PropertySearchForm({
  variant,
  store,
  city,
  label,
  check,
  onSearch,
}: {
  variant: "list" | "map";
  /** The typed text, kept by the page so it survives switching between List and Map. */
  store: SearchTextStore;
  city: string;
  /** What can be searched: the field's label, and the map's placeholder. */
  label: string;
  /** The search a pick runs: suggested projects it would find nothing for are left out. */
  check?: SuggestionCheck;
  /** Search for this text (typed or picked). The page empties the box once it is applied. */
  onSearch: (text: string) => void;
}) {
  const q = useSearchText(store);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchActive, setSearchActive] = useState(-1);
  const inputId = useId();
  const suggestionListId = useId();
  const { suggestions, isFetching: suggestionsFetching, isError: suggestionsError, refetch: refetchSuggestions } =
    useSearchSuggestions(q, { city, kinds: PROPERTY_SUGGESTION_KINDS, check });
  const map = variant === "map";

  const pickSuggestion = (suggestion: SearchSuggestion) => {
    setSearchOpen(false);
    setSearchActive(-1);
    onSearch(suggestion.name);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (searchOpen && searchActive >= 0 && suggestions[searchActive]) {
      pickSuggestion(suggestions[searchActive]);
      return;
    }
    setSearchOpen(false);
    setSearchActive(-1);
    onSearch(q);
  };
  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setSearchOpen(false);
      return;
    }
    if (!suggestions.length || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    event.preventDefault();
    setSearchOpen(true);
    const step = event.key === "ArrowDown" ? 1 : -1;
    setSearchActive((active) => active < 0
      ? step === 1 ? 0 : suggestions.length - 1
      : (active + step + suggestions.length) % suggestions.length);
  };
  const suggestionPopup = searchOpen && q.trim() ? (
    <div
      id={suggestionListId}
      role="listbox"
      aria-label="Search suggestions"
      className="absolute top-full right-0 left-0 z-30 mt-2 max-h-[min(360px,50vh)] overflow-y-auto rounded-[20px] border border-rez-smoke bg-white p-1.5 shadow-rez-lg"
    >
      {suggestions.map((suggestion, index) => (
        <button
          key={`${suggestion.kind}:${suggestion.id || suggestion.name}`}
          id={`${suggestionListId}-${index}`}
          type="button"
          role="option"
          aria-selected={searchActive === index}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => pickSuggestion(suggestion)}
          className={cn(
            "flex min-h-11 w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm hover:bg-rez-cloud",
            searchActive === index && "bg-rez-cloud",
          )}
        >
          <span>{suggestion.name}</span>
          <span className="ml-3 text-xs capitalize text-rez-graphite">
            {suggestion.kind === "subRegion" ? "Sub-region" : suggestion.kind}
          </span>
        </button>
      ))}
      {suggestionsFetching && suggestions.length === 0 && <p role="status" className="p-3 text-sm text-rez-graphite">Searching…</p>}
      {suggestionsError ? (
        <p role="status" className="p-3 text-sm text-rez-graphite">
          Suggestions unavailable.{" "}
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => void refetchSuggestions()} className="underline">
            Retry
          </button>
        </p>
      ) : !suggestionsFetching && suggestions.length === 0 ? (
        <p role="status" className="p-3 text-sm text-rez-graphite">No suggestions. Submit to search this text.</p>
      ) : null}
    </div>
  ) : null;

  const field = (
    <div className="relative min-w-0 flex-1">
      <input
        id={inputId}
        value={q}
        onChange={(e) => {
          store.set(e.target.value);
          setSearchOpen(true);
          setSearchActive(-1);
        }}
        onFocus={() => setSearchOpen(true)}
        onBlur={() => setSearchOpen(false)}
        onKeyDown={onSearchKeyDown}
        placeholder={map ? label : "Search for location or building"}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={searchOpen && q.trim() !== ""}
        aria-controls={searchOpen && q.trim() !== "" ? suggestionListId : undefined}
        aria-activedescendant={searchOpen && searchActive >= 0 ? `${suggestionListId}-${searchActive}` : undefined}
        className={
          map
            ? "h-full w-full min-w-0 bg-transparent px-2.5 text-[max(12px,calc(15px*var(--property-type-scale,1)))] outline-none placeholder:text-[#767a88]"
            : "h-10 w-full min-w-0 bg-transparent px-2.5 text-sm outline-none placeholder:text-[#767a88] sm:h-[clamp(40px,2.75vw,48px)] short:h-9 sm:px-3 sm:text-[clamp(14px,0.86vw,15px)]"
        }
      />
      {suggestionPopup}
    </div>
  );

  if (map) {
    return (
      <form
        role="search"
        onSubmit={submit}
        className="pointer-events-auto flex h-[52px] max-sm:h-11 max-w-[520px] min-w-0 flex-1 items-center gap-1 rounded-full bg-white pr-1.5 pl-[18px] shadow-rez-md focus-within:ring-2 focus-within:ring-rez-mocaccino"
      >
        <Icon name="search" size={18} />
        <label htmlFor={inputId} className="sr-only">
          {label}
        </label>
        {field}
        <button type="submit" className="sr-only">
          Search
        </button>
      </form>
    );
  }
  return (
    <form
      role="search"
      onSubmit={submit}
      className="flex min-w-0 flex-1 items-center rounded-md border border-rez-smoke bg-white focus-within:border-rez-mocaccino sm:rounded-full sm:py-1.5 sm:pr-1.5 sm:pl-3.5 sm:shadow-rez-sm"
    >
      <Icon name="search" size={18} className="ml-3 shrink-0 text-rez-graphite sm:ml-1" />
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      {field}
      {q && (
        <button
          type="button"
          // Clears only the typed text: each applied term has its own chip.
          onClick={() => store.set("")}
          aria-label="Clear search text"
          className="mr-1 flex size-9 items-center justify-center rounded-full text-rez-graphite hover:bg-rez-cloud hover:text-black"
        >
          <Icon name="x" size={14} />
        </button>
      )}
      <Button type="submit" size="lg" className="h-[clamp(40px,2.75vw,48px)] short:h-9 px-[clamp(18px,1.37vw,24px)] text-[clamp(15px,0.92vw,16px)] max-sm:hidden">
        <Icon name="search" size={20} />
        Search
      </Button>
    </form>
  );
}
