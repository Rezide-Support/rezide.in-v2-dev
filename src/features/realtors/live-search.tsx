"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import { HeroSuggestions } from "@/features/search/hero-suggestions";
import { isSymbolOnlySearch, SYMBOL_ONLY_SEARCH_ERROR } from "@/features/search/search-term";
import { useUrlCriteria } from "@/features/search/use-url-criteria";
import { directoryQueries } from "@/services/realtor-directory";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/common/segmented";
import { parseDirectoryCriteria, serializeDirectoryCriteria } from "./directory-criteria";
import { directoryPersonHref, suggestionFilter, type DirectorySuggestion } from "./directory-model";

export function LiveRealtorSearch() {
  const { criteria, update } = useUrlCriteria(parseDirectoryCriteria, serializeDirectoryCriteria);
  const current = criteria.broker.join(", ");
  const [input, setInput] = useState(current), [last, setLast] = useState(current);
  const [debounced, setDebounced] = useState(""), [open, setOpen] = useState(false);
  const [invalidSearch, setInvalidSearch] = useState(false);
  const id = useId();
  const errorId = `${id}-error`;
  const listId = `${id}-suggestions`;
  const router = useRouter();
  const [active, setActive] = useState(-1);
  if (last !== current) { setLast(current); setInput(current); setInvalidSearch(false); }
  const symbolOnly = isSymbolOnlySearch(input);
  const searchError = symbolOnly ? SYMBOL_ONLY_SEARCH_ERROR : invalidSearch ? "Enter a search term." : null;
  useEffect(() => { const timer = setTimeout(() => setDebounced(input.trim()), 300); return () => clearTimeout(timer); }, [input]);
  const query = useQuery({ ...directoryQueries.suggestions(debounced), enabled: open && !symbolOnly && !!debounced && debounced === input.trim() });
  const suggestions = !symbolOnly && !query.isError && debounced === input.trim() ? query.data?.result.filter(s => (criteria.by !== "firm" || s.source === "Broker") && ((s.source === "Agent" && !!s.id && !!s.firmName) || ["Broker", "locality", "Sub Region", "project"].includes(s.source))) : undefined;
  const showList = open && !!input.trim() && !!suggestions?.length;
  const activate = (s: DirectorySuggestion) => {
    setInvalidSearch(false);
    if (s.source === "Agent" && s.id && s.firmName) { setOpen(false); router.push(directoryPersonHref({ name: s.firmName }, { id: s.id })); }
    else select(s);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (symbolOnly) return;
    if (showList && active >= 0 && suggestions?.[active]) return activate(suggestions[active]);
    setOpen(false);
    const term = input.trim();
    if (input && !term) {
      setInvalidSearch(true);
      return;
    }
    setInvalidSearch(false);
    update({ broker: term ? [term] : [] });
    document.getElementById("realtor-results")?.scrollIntoView({ behavior: "smooth" });
  };
  const select = (s: DirectorySuggestion) => {
    const patch = suggestionFilter(s);
    if (!patch) return;
    update(s.source === "Broker" ? { ...patch, by: "firm" } : patch);
    setInput(""); setOpen(false);
    document.getElementById("realtor-results")?.scrollIntoView({ behavior: "smooth" });
  };
  return <div className="w-full">
  <form role="search" onSubmit={submit} className="pointer-events-auto relative flex w-full flex-col gap-2.5 rounded-[20px] border border-rez-smoke bg-white p-2 text-black shadow-rez-lg sm:min-h-[clamp(54px,3.7vw,64px)] sm:flex-row sm:items-center sm:gap-2 sm:rounded-full sm:p-[clamp(5px,0.35vw,6px)]" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <Segmented label="Search by" value={criteria.by} onChange={by => { setOpen(false); update({ by }); }} options={[{ value: "name", label: "By Name" }, { value: "firm", label: "By Firm" }]} appearance="track" className="w-full justify-center self-center rounded-full p-1 sm:w-auto sm:shrink-0" itemClassName="h-9 flex-1 rounded-full px-5 text-[13px] sm:h-[clamp(38px,2.3vw,40px)] sm:flex-none sm:px-[clamp(12px,1vw,18px)] sm:text-[clamp(14px,0.9vw,15px)]" />
    <div className="flex w-full min-w-0 items-center rounded-full border border-rez-smoke p-1 max-sm:relative sm:flex-1 sm:border-0 sm:p-0">
    <div className="flex min-w-0 flex-1 items-center gap-2 pl-2.5 sm:relative sm:gap-3 sm:pl-3"><Image src="/images/realtors/search-mobile.svg" width={20} height={20} alt="" className="shrink-0 sm:hidden" /><Image src="/images/realtors/search.svg" width={24} height={24} alt="" className="hidden shrink-0 sm:block" /><label htmlFor={id} className="sr-only">Search realtors, firms or locations</label><input id={id} value={input} onChange={e => { setInput(e.target.value); setInvalidSearch(false); setActive(-1); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={e => {
      if (e.key === "Escape") { setOpen(false); setActive(-1); return; }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && suggestions?.length) {
        e.preventDefault(); setOpen(true);
        const next = active < 0 ? (e.key === "ArrowDown" ? 0 : suggestions.length - 1) : (active + (e.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length;
        setActive(next); document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
      }
    }} role="combobox" aria-invalid={!!searchError || undefined} aria-describedby={searchError ? errorId : undefined} aria-autocomplete="list" aria-expanded={showList} aria-controls={showList ? listId : undefined} aria-activedescendant={showList && active >= 0 && suggestions?.[active] ? `${listId}-${active}` : undefined} autoComplete="off" placeholder={criteria.by === "firm" ? "Search Firm" : "Search Realtor"} className="h-9 w-full min-w-0 bg-transparent px-2.5 text-[13px] outline-none placeholder:text-[#767a88] placeholder:text-[13px] sm:placeholder:text-[clamp(14px,0.9vw,15px)] sm:h-[clamp(42px,2.8vw,48px)] sm:px-3 sm:text-[clamp(14px,0.9vw,15px)]" />
      {open && !symbolOnly && !!input.trim() && (
        <HeroSuggestions
          id={listId}
          active={active}
          onHighlight={setActive}
          onPick={(index) => {
            const suggestion = suggestions?.[index];
            if (suggestion) activate(suggestion);
          }}
          items={(suggestions ?? []).map((s) => ({
            key: `${s.source}:${s.id}:${s.name}`,
            name: s.name,
            detail: s.source === "Agent" ? `Realtor · ${s.firmName}` : s.source === "project" ? "Project" : s.source,
            person: s.source === "Agent" || s.source === "Broker",
          }))}
          status={query.isError ? (
            <>Suggestions unavailable. You can still submit a name search. <button type="button" className="underline" onClick={() => query.refetch()}>Retry</button></>
          ) : !suggestions ? "Searching…" : "No suggestions. Press Search to search this name."}
        />
      )}
    </div>
    <Button type="submit" disabled={symbolOnly} size="lg" className="h-8 shrink-0 rounded-full px-3.5 text-[12px] sm:ml-2 sm:h-[clamp(42px,2.8vw,48px)] sm:min-w-[clamp(120px,8vw,140px)] sm:px-5 sm:text-[clamp(15px,0.95vw,16px)]">Search</Button>
    </div>
  </form>
  {searchError && <p id={errorId} role="alert" className="mt-2 w-fit rounded-lg bg-white px-3 py-1 text-xs font-medium text-destructive">{searchError}</p>}
  </div>;
}
