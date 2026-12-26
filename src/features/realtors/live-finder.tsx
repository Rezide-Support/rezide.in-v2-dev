"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { RemovableChip } from "@/components/common/chip";
import { useUrlCriteria } from "@/features/search/use-url-criteria";
import { directoryQueries } from "@/services/realtor-directory";
import { EmptyState, ErrorState } from "@/components/common/feedback";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pagination } from "@/components/common/pagination";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { directoryFilters, parseDirectoryCriteria, serializeDirectoryCriteria } from "./directory-criteria";
import { flattenPeople } from "./directory-model";
import { directoryOptions, matchesDirectoryPerson, type DirectoryGender } from "./directory-filtering";
import { DirectoryCard } from "./directory-cards";
import { LazyDirectoryLeadForm, preloadDirectoryLeadForm } from "./lazy-directory-lead-form";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Icon } from "@/components/brand/icon";

/** While the options load, or if they fail: the same empty lists as before. */
const NO_OPTIONS = directoryOptions([]);

export function LiveRealtorFinder() {
  const [invitationOpen, setInvitationOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { criteria, update } = useUrlCriteria(parseDirectoryCriteria, serializeDirectoryCriteria);
  const filters = directoryFilters(criteria), byName = criteria.by === "name";
  const firms = useQuery({ ...directoryQueries.firms(filters, criteria.page), enabled: !byName });
  // The backend searches firm names and firm specializations. By Name applies both filters to people.
  const people = useQuery({ ...directoryQueries.people({ ...filters, broker: [], specializations: undefined }), enabled: byName });
  // One small request: the server builds the options from every firm in the city (PERF-06).
  const optionsQuery = useQuery(directoryQueries.options(criteria.city ?? ""));
  const allPeople = people.data ? flattenPeople(people.data).filter(({ person }) => matchesDirectoryPerson(person, criteria)) : undefined;
  const total = byName ? allPeople?.length : firms.data?.broker_count;
  const pageCount = Math.max(1, Math.ceil((total || 0) / 6));
  const page = Math.min(criteria.page, pageCount);
  useEffect(() => {
    if (total !== undefined && criteria.page > pageCount) update({ page: pageCount });
  }, [total, criteria.page, pageCount, update]);
  const items = byName ? allPeople?.slice((page - 1) * 6, page * 6) : firms.data?.data.map(firm => ({ firm, person: undefined }));
  const query = byName ? people : firms;
  const anyFilter = Object.entries(filters).some(([key, value]) => key !== "city" && value?.length) || !!criteria.language || !!criteria.gender;
  const clear = () => update({ subRegions: [], locality: [], projects: [], broker: [], specializations: [], language: "", gender: "" });
  const appliedFilters = [
    ...criteria.specializations.map(value => ({ key: `specialization:${value}`, value, remove: () => update({ specializations: criteria.specializations.filter(item => item !== value) }) })),
    ...criteria.subRegions.map(value => ({ key: `location:${value}`, value, remove: () => update({ subRegions: criteria.subRegions.filter(item => item !== value) }) })),
    ...(byName && criteria.language ? [{ key: "language", value: criteria.language, remove: () => update({ language: "" }) }] : []),
    ...(byName && criteria.gender ? [{ key: "gender", value: criteria.gender, remove: () => update({ gender: "" }) }] : []),
  ];
  const options = optionsQuery.data ?? NO_OPTIONS;
  const locations = [...new Set([...options.locations, ...criteria.subRegions])].sort();
  const specializations = [...new Set([...options.specializations, ...criteria.specializations])].sort();
  const languages = [...new Set([...options.languages, ...(criteria.language ? [criteria.language] : [])])].sort();
  const filterControls = <>
    <DirectoryFilterSelect label="Specialization" disabled={optionsQuery.isPending} value={criteria.specializations[0] || ""} options={specializations} onChange={value => update({ specializations: value ? [value] : [] })} />
    <DirectoryFilterSelect label="Location" disabled={optionsQuery.isPending} title="Areas supplied by the selected city firm directory" value={criteria.subRegions[0] || ""} options={locations} onChange={value => update({ subRegions: value ? [value] : [] })} />
    {byName && <><DirectoryFilterSelect label="Language" disabled={optionsQuery.isPending} value={criteria.language} options={languages} onChange={language => update({ language })} /><DirectoryFilterSelect label="Gender" disabled={optionsQuery.isPending} title="Temporary approximation from salutation: Mr. → Male; Ms., Mrs., Miss → Female. Other or missing titles are Not specified." value={criteria.gender} options={options.genders} onChange={gender => update({ gender: gender as "" | DirectoryGender })} /></>}
    <Button variant="link" className="text-sm text-rez-mocaccino-ink underline" disabled={!anyFilter} onClick={clear}>Clear all</Button>
  </>;
  return <>
    <section id="realtor-results" className="scroll-mt-4 px-5 pt-10 sm:px-8 md:pt-20 lg:px-12 xl:px-20 lg:max-[1599.98px]:pt-12"><div className="mx-auto flex max-w-[1280px] flex-col gap-6 lg:max-[1599.98px]:gap-5">
      <div className="hidden items-center gap-3 sm:flex sm:flex-wrap">{filterControls}</div>
      {optionsQuery.isError && <p className="text-xs" role="status">Filter options could not load. You can still search. <button className="underline" onClick={() => optionsQuery.refetch()}>Retry options</button></p>}
      <div className="flex min-w-0 items-start gap-2 sm:hidden">
        <Button variant="outline" className="h-8 gap-1 rounded-xl px-4 text-[13px]" onClick={() => setFiltersOpen(true)}>Filters<Icon name="chevron-left" size={16} className="-rotate-90" /></Button>
        {appliedFilters.length > 0 && (
          <div className="min-w-0 flex-1 overflow-x-auto pb-2 [--spacing:0.25rem] [--text-sm:0.875rem] [scrollbar-color:#e1e1e6_transparent] [scrollbar-width:thin]">
            <div className="flex h-8 w-max items-center gap-2 whitespace-nowrap">
              {appliedFilters.map(({ key, value, remove }) => (
                <RemovableChip key={key} size="sm" label={value} onRemove={remove}>{value}</RemovableChip>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="flex items-baseline justify-between gap-3"><h2 className="min-w-0 text-[22px] leading-normal font-medium tracking-normal sm:text-[44px] sm:leading-none sm:tracking-[-0.02em] lg:text-[60px] lg:max-[1599.98px]:text-[46px]"><span className="font-bold text-black sm:font-semibold sm:text-rez-mocaccino">All</span> {byName ? "Realtors" : "Firms"}<span className="hidden sm:inline">.</span></h2><span aria-live="polite" className="shrink-0 text-sm text-rez-space sm:text-base">{total === undefined ? query.isError ? "Unavailable" : "Loading…" : `${total} found`}</span></div>
    </div></section>
    <section className="px-5 pt-3.5 pb-10 sm:px-8 sm:pt-6 sm:pb-12 lg:px-12 xl:px-20"><div className="mx-auto max-w-[1280px]" aria-busy={query.isFetching}>
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => query.refetch()} /> : !items ? <div className="grid gap-3.5 sm:gap-6 xl:grid-cols-2 xl:gap-8">{[0, 1, 2, 3].map(i => <div key={i} className="h-[246px] animate-pulse rounded-[18px] bg-rez-cloud" />)}</div> : !items.length ? <EmptyState icon="user" title={`No ${byName ? "realtors" : "firms"} match your search.`} action={anyFilter ? <Button onClick={clear}>Clear filters</Button> : undefined}>Try a different name or location.</EmptyState> : <><ul className="grid grid-cols-1 gap-3.5 sm:gap-6 xl:grid-cols-2 xl:gap-8 xl:max-[1599.98px]:gap-6">{items.map(({ firm, person }) => <li key={`${firm.id}:${person?.id || "firm"}`}><DirectoryCard firm={firm} person={person} /></li>)}</ul><Pagination page={page} pageCount={pageCount} onChange={page => update({ page }, { scroll: true })} /></>}
    </div></section>
    <div className="px-4 pb-12 text-center md:pb-20"><Button variant="link" className="max-w-full text-sm whitespace-normal" onClick={() => setInvitationOpen(true)} onPointerEnter={preloadDirectoryLeadForm} onFocus={preloadDirectoryLeadForm} onPointerDown={preloadDirectoryLeadForm}>Can’t find your realtor? Request an invitation</Button></div>
    <Dialog open={invitationOpen} onOpenChange={setInvitationOpen}><DialogContent className="sm:max-w-[583px]"><DialogHeader><DialogTitle>Request a realtor invitation</DialogTitle><DialogDescription>Tell us who you’d like to see on Rezide.</DialogDescription></DialogHeader><LazyDirectoryLeadForm invitation embedded /></DialogContent></Dialog>
    <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}><SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-[32px] p-5 pb-8"><div aria-hidden className="mx-auto h-1 w-12 rounded-sm bg-rez-smoke" /><SheetHeader className="p-0"><SheetTitle className="text-lg">Filter realtors</SheetTitle><SheetDescription>Choose your filters. Gender is temporarily based on salutation.</SheetDescription></SheetHeader><div className="flex flex-col gap-3">{filterControls}</div><Button onClick={() => setFiltersOpen(false)}>Show results</Button></SheetContent></Sheet>
  </>;
}

function DirectoryFilterSelect({ label, title, value, options, disabled, onChange }: { label: string; title?: string; value: string; options: string[]; disabled: boolean; onChange: (value: string) => void }) {
  const allValue = "__all__";
  return <Select value={value || allValue} onValueChange={next => onChange(next === allValue ? "" : next)} disabled={disabled}>
    <SelectTrigger aria-label={label} title={title} className="w-full min-w-0 gap-3 rounded-full border-rez-smoke px-5 text-left text-sm font-semibold data-[size=default]:h-auto data-[size=default]:min-h-12 *:data-[slot=select-value]:line-clamp-none *:data-[slot=select-value]:block max-sm:whitespace-normal max-sm:*:data-[slot=select-value]:wrap-anywhere sm:w-max sm:min-w-[190px] lg:max-[1599.98px]:data-[size=default]:min-h-10">
      <SelectValue placeholder={label} />
    </SelectTrigger>
    <SelectContent position="popper" align="start" collisionPadding={16} className="z-[60] max-h-[min(320px,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] min-w-0 max-w-[calc(100vw-32px)] bg-white">
      <SelectGroup>
        {[{ value: allValue, label }, ...options.map(option => ({ value: option, label: option }))].map(item => (
          <SelectItem key={item.value} value={item.value} className="min-h-9 py-2 pl-2.5 pr-7 whitespace-normal wrap-anywhere">
            {item.label}
          </SelectItem>
        ))}
      </SelectGroup>
    </SelectContent>
  </Select>;
}
