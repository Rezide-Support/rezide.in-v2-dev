"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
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
  const id = useId();
  const router = useRouter();
  const [active, setActive] = useState(-1);
  if (last !== current) { setLast(current); setInput(current); }
  useEffect(() => { const timer = setTimeout(() => setDebounced(input.trim()), 300); return () => clearTimeout(timer); }, [input]);
  const query = useQuery({ ...directoryQueries.suggestions(debounced), enabled: open && !!debounced && debounced === input.trim() });
  const suggestions = debounced === input.trim() ? query.data?.result.filter(s => (criteria.by !== "firm" || s.source === "Broker") && ((s.source === "Agent" && !!s.id && !!s.firmName) || ["Broker", "locality", "Sub Region", "project"].includes(s.source))) : undefined;
  const showList = open && !!input.trim() && !!suggestions?.length;
  const activate = (s: DirectorySuggestion) => {
    if (s.source === "Agent" && s.id && s.firmName) { setOpen(false); router.push(directoryPersonHref({ name: s.firmName }, { id: s.id })); }
    else select(s);
  };
  const submit = (e: FormEvent) => { e.preventDefault(); if (showList && active >= 0 && suggestions?.[active]) { activate(suggestions[active]); return; } setOpen(false); update({ broker: input.trim() ? [input.trim()] : [] }); document.getElementById("realtor-results")?.scrollIntoView({ behavior: "smooth" }); };
  const select = (s: DirectorySuggestion) => {
    const patch = suggestionFilter(s);
    if (!patch) return;
    update(patch);
    setInput(""); setOpen(false);
    document.getElementById("realtor-results")?.scrollIntoView({ behavior: "smooth" });
  };
  return <form role="search" onSubmit={submit} className="pointer-events-auto relative flex w-full flex-col gap-2.5 rounded-[20px] border border-rez-smoke bg-white p-2 text-black shadow-rez-lg sm:min-h-[clamp(54px,3.7vw,64px)] sm:flex-row sm:items-center sm:gap-2 sm:rounded-full sm:p-[clamp(5px,0.35vw,6px)]" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <Segmented label="Search by" value={criteria.by} onChange={by => { setOpen(false); update({ by }); }} options={[{ value: "name", label: "By Name" }, { value: "firm", label: "By Firm" }]} appearance="track" className="w-full justify-center self-center rounded-full p-1 sm:w-auto sm:shrink-0" itemClassName="h-9 flex-1 rounded-full px-5 text-[13px] sm:h-[clamp(38px,2.3vw,40px)] sm:flex-none sm:px-[clamp(12px,1vw,18px)] sm:text-[clamp(14px,0.9vw,15px)]" />
    <div className="flex w-full min-w-0 items-center rounded-full border border-rez-smoke p-1 sm:flex-1 sm:border-0 sm:p-0">
    <div className="flex min-w-0 flex-1 items-center gap-2 pl-2.5 sm:gap-3 sm:pl-3"><Image src="/images/realtors/search-mobile.svg" width={20} height={20} alt="" className="shrink-0 sm:hidden" /><Image src="/images/realtors/search.svg" width={24} height={24} alt="" className="hidden shrink-0 sm:block" /><label htmlFor={id} className="sr-only">Search realtors, firms or locations</label><input id={id} value={input} onChange={e => { setInput(e.target.value); setActive(-1); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={e => {
      if (e.key === "Escape") { setOpen(false); setActive(-1); return; }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && suggestions?.length) {
        e.preventDefault(); setOpen(true);
        const next = active < 0 ? (e.key === "ArrowDown" ? 0 : suggestions.length - 1) : (active + (e.key === "ArrowDown" ? 1 : -1) + suggestions.length) % suggestions.length;
        setActive(next); document.getElementById(`${id}-option-${next}`)?.scrollIntoView({ block: "nearest" });
      }
    }} role="combobox" aria-autocomplete="list" aria-expanded={showList} aria-controls={showList ? `${id}-suggestions` : undefined} aria-activedescendant={showList && active >= 0 && suggestions?.[active] ? `${id}-option-${active}` : undefined} autoComplete="off" placeholder={criteria.by === "firm" ? "Search Firm" : "Search Realtor"} className="h-9 w-full min-w-0 bg-transparent px-2.5 text-[13px] outline-none placeholder:text-[#767a88] placeholder:text-[13px] sm:placeholder:text-[clamp(14px,0.9vw,15px)] sm:h-[clamp(42px,2.8vw,48px)] sm:px-3 sm:text-[clamp(14px,0.9vw,15px)]" /></div>
    <Button type="submit" size="lg" className="h-8 shrink-0 rounded-full px-3.5 text-[12px] sm:ml-2 sm:h-[clamp(42px,2.8vw,48px)] sm:min-w-[clamp(120px,8vw,140px)] sm:px-5 sm:text-[clamp(15px,0.95vw,16px)]">Search</Button>
    </div>
    <div className="absolute top-[calc(100%+8px)] right-0 left-0 z-30 rounded-2xl bg-white text-black shadow-rez-lg">
      {open && !!input.trim() && <div className="max-h-[280px] overflow-y-auto rounded-xl border border-rez-smoke p-2">
        {query.isError ? <p role="status" className="p-2 text-sm">Suggestions unavailable. You can still submit a name search. <button type="button" className="underline" onClick={() => query.refetch()}>Retry</button></p> : !suggestions ? <p className="p-2 text-sm" role="status">Searching…</p> : !suggestions.length ? <p className="p-2 text-sm">No suggestions. Press Search to search this name.</p> : <ul id={`${id}-suggestions`} role="listbox" aria-label="Suggestions">{suggestions.map((s, index) => <li key={`${s.source}:${s.id}:${index}`} id={`${id}-option-${index}`} role="option" aria-selected={active === index} onMouseDown={event => event.preventDefault()} onMouseMove={() => setActive(index)} onClick={() => activate(s)} className={`cursor-pointer rounded-lg p-3 ${active === index ? "bg-rez-cloud" : "hover:bg-rez-cloud"}`}>{s.name}<span className="ml-2 text-xs text-rez-graphite">{s.source === "Agent" ? `Realtor · ${s.firmName}` : s.source}</span></li>)}</ul>}
      </div>}
    </div>
  </form>;
}
