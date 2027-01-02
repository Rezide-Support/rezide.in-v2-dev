"use client";

import { useQuery } from "@tanstack/react-query";
import { useId, useMemo, useState, type FormEvent } from "react";
import { Icon } from "@/components/brand/icon";
import { RemovableChip } from "@/components/common/chip";
import { EmptyState, ErrorState } from "@/components/common/feedback";
import { joinQueryTerms, queryTerms } from "@/features/search/query-terms";
import { MatchingTerms, SearchTermChips } from "@/features/search/search-term-chips";
import { addSearchTerm } from "@/features/search/search-terms";
import { MultiSelectDialog, type OptionGroup } from "@/components/common/multi-select-dialog";
import { Pagination } from "@/components/common/pagination";
import { Button } from "@/components/ui/button";
import { SearchSelect } from "@/components/common/search-select";
import { PER_PAGE_OPTIONS, PROJECT_SORT_OPTIONS, parseProjectCriteria, serializeProjectCriteria } from "@/features/search/criteria";
import type { SuggestionCheck } from "@/features/search/use-search-suggestions";
import { useUrlCriteria } from "@/features/search/use-url-criteria";
import { BUDGET_TIERS, PROJECT_STATUS_LABEL, PROJECT_VIEWS } from "@/lib/constants";
import { pluralize } from "@/lib/format";
import { projectQueries } from "@/lib/queries";
import { useLeadingDebounce } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import type { ProjectSearchCriteria, ProjectSortKey, ProjectStatus } from "@/types/models";
import { LocationDialog } from "./location-dialog";
import { ProjectCard } from "./project-card";
import { ProjectSearchInput } from "./project-search-input";
import { ProjectFilterDrawer, RESET_DRAWER, countDrawerFilters, drawerChips, drawerValues } from "./project-filter-drawer";

/** Active-filter chips: small on phones (as rezide.in), 12px from tablets up. */
const CHIP = "sm:h-7 sm:gap-1.5 sm:pr-2 sm:pl-3 sm:text-xs";

type FilterKey = "status" | "budget" | "localities" | "localityNames" | "views" | "years";

const LABELS: Record<FilterKey, string> = {
  status: "Status",
  budget: "Budget",
  localities: "Location",
  localityNames: "Location",
  views: "Views",
  years: "Possession",
};

function groupsFor(key: Exclude<FilterKey, "localities">): OptionGroup[] {
  switch (key) {
    case "status":
      return [{ label: "Status", options: (Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).map((s) => ({ value: s, label: PROJECT_STATUS_LABEL[s] })) }];
    case "budget":
      return [{ label: "Budget", options: BUDGET_TIERS.map((t) => ({ value: t.id, label: `${t.label} · ${t.range}` })) }];
    case "years":
      return [{ label: "Possession year", options: [2026, 2027, 2028, 2029, 2030].map((y) => ({ value: String(y), label: `Possession ${y}` })) }];
    default:
      return PROJECT_VIEWS.map((g) => ({ label: g.group, options: g.items.map((v) => ({ value: v, label: v })) }));
  }
}

const valuesOf = (c: ProjectSearchCriteria, key: FilterKey): string[] =>
  key === "years" ? c.years.map(String) : (c[key] as string[]);

const labelOf = (key: FilterKey, v: string) =>
  key === "status"
    ? PROJECT_STATUS_LABEL[v as ProjectStatus]
    : key === "budget"
      ? (BUDGET_TIERS.find((t) => t.id === v)?.label ?? v)
      : key === "years"
        ? `Possession ${v}`
        : v;

const withValues = (key: FilterKey, values: string[]): Partial<ProjectSearchCriteria> =>
  key === "years"
    ? { years: values.map(Number) }
    : key === "status"
      ? { status: values as ProjectStatus[] }
      : { [key]: values };

/** The search bar. A component of its own so typing re-renders only the bar, not every card (performance audit PERF-72). */
function ProjectSearchForm({ city, check, onSearch }: { city: string; check?: SuggestionCheck; onSearch: (text: string) => void }) {
  // What's being typed. An applied search shows as its chip below, so the box starts empty and
  // empties again once a search is applied.
  const [q, setQ] = useState("");
  const inputId = useId();
  const search = (text: string) => {
    setQ("");
    onSearch(text);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    search(q);
  };
  return (
    <form
      role="search"
      onSubmit={submit}
      className="flex min-w-0 flex-1 items-center rounded-md border border-rez-smoke bg-white focus-within:border-rez-mocaccino sm:rounded-full sm:py-1.5 sm:pr-1.5 sm:pl-3.5 sm:shadow-rez-sm"
    >
      <label htmlFor={inputId} className="sr-only">
        Search project, developer or locality
      </label>
      <Icon name="search" size={18} className="ml-3 shrink-0 text-rez-graphite sm:ml-1" />
      {/* As rezide.in: suggests projects, builders and places from 3 letters, with hints before that. */}
      <ProjectSearchInput
        id={inputId}
        value={q}
        onChange={setQ}
        onPick={search}
        city={city}
        check={check}
        className="h-10 min-w-0 flex-1 bg-transparent px-2.5 text-sm outline-none placeholder:text-[#767a88] sm:h-[clamp(40px,2.75vw,48px)] short:h-9 sm:px-3 sm:text-[clamp(14px,0.86vw,15px)] [&::-webkit-search-cancel-button]:hidden"
      />
      {/* Phones search from the keyboard's Search key, as on rezide.in. */}
      <Button type="submit" size="lg" className="h-[clamp(40px,2.75vw,48px)] short:h-9 px-[clamp(18px,1.37vw,24px)] text-[clamp(15px,0.92vw,16px)] max-sm:hidden">
        <Icon name="search" size={20} />
        Search
      </Button>
    </form>
  );
}

export function ProjectSearch() {
  const { criteria, update } = useUrlCriteria(parseProjectCriteria, serializeProjectCriteria);
  const query = useQuery(projectQueries.search(criteria));
  const [openKey, setOpenKey] = useState<FilterKey | null>(null);
  // The filter the dialog shows. It outlives openKey, so the dialog keeps its options and count while it closes.
  const [dialogKey, setDialogKey] = useState<FilterKey>("status");
  const [drawerOpen, setDrawerOpen] = useState(false);
  // The applied search terms, one chip each. Each search adds a term, as many as the user likes;
  // an empty box or a term already applied (any letter case) sends nothing.
  const terms = queryTerms(criteria.q);
  const search = (text: string) => {
    const { terms: next, status } = addSearchTerm(terms, text);
    if (status === "added") update({ q: joinQueryTerms(next) });
  };
  const removeTerm = (term: string) => update({ q: joinQueryTerms(terms.filter((t) => t !== term)) });

  const openDrawer = () => setDrawerOpen(true);
  const applyDrawer = (draft: Partial<ProjectSearchCriteria>) => {
    update(draft);
    setDrawerOpen(false);
  };
  // The applied search's total: the dialogs show it, with no request, until a choice changes.
  const appliedTotal = query.isPlaceholderData ? undefined : query.data?.total;

  const keys: FilterKey[] = ["status", "budget", "localities", "localityNames", "views", "years"];
  // The filter buttons. Possession has none, and a home Location card's locality has none (the Location
  // button picks sub-regions): both still show as removable chips.
  const buttonKeys = keys.filter((k) => k !== "years" && k !== "localityNames");
  const data = query.data;
  const chips = keys.flatMap((k) => valuesOf(criteria, k).map((v) => ({ k, v })));
  // The Filters drawer's choices (project type, unit type, BHK, area, video / VR).
  const moreChips = drawerChips(criteria);
  const hasActiveSearch = chips.length > 0 || moreChips.length > 0 || Boolean(criteria.q);
  const drawerCount = countDrawerFilters(criteria);
  const clearAll = () => update({ q: "", status: [], budget: [], localities: [], localityNames: [], views: [], years: [], ...RESET_DRAWER });

  return (
    <div className="flex-1 px-4 pt-5 pb-24 md:px-8 short:pt-3">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-[18px] sm:gap-[clamp(12px,0.8vw,18px)] short:gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-4 max-sm:gap-3">
          {/* Sizes on this page follow the screen width: full size on big monitors, a bit smaller on laptops; phones unchanged. */}
          <h1 className="text-[26px] leading-[1.1] font-semibold tracking-[-0.02em] max-sm:text-xl md:text-[clamp(26px,1.83vw,32px)]">
            {/* Phones: rezide.in's "Projects (6063)". */}
            <span className="sm:hidden">Projects{data ? ` (${data.total})` : ""}</span>
            <span className="max-sm:hidden">
              <span className="font-extrabold">{criteria.city}</span> Projects.
            </span>
          </h1>
          {/* Phones: the same pills, smaller, in one row that scrolls sideways. */}
          <div className="flex items-center gap-2.5 max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:gap-2 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-0.5 max-sm:scrollbar-none sm:flex-wrap">
            {buttonKeys.map((k) => {
              const vals = valuesOf(criteria, k);
              return (
                <button
                  key={k}
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setDialogKey(k);
                    setOpenKey(k);
                  }}
                  className={cn(
                    // Same size whether or not a value is chosen; only the colour and weight change.
                    "flex h-[clamp(40px,2.75vw,48px)] shrink-0 items-center gap-2.5 rounded-full border pr-[clamp(12px,0.92vw,16px)] pl-[clamp(16px,1.26vw,22px)] text-[clamp(14px,0.86vw,15px)] whitespace-nowrap hover:border-black short:h-9 max-sm:h-10 max-sm:gap-1.5 max-sm:pr-3 max-sm:pl-4 max-sm:text-sm",
                    vals.length ? "border-black bg-rez-cloud font-semibold" : "border-rez-smoke bg-white font-medium",
                  )}
                >
                  {vals.length === 0 ? LABELS[k] : vals.length === 1 ? labelOf(k, vals[0]) : `${LABELS[k]} · ${vals.length}`}
                  <Icon name="chevron-left" size={14} className="-rotate-90" />
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-4">
        {/* Suggests only projects these filters find (the status chosen, budget, location...). */}
        <ProjectSearchForm city={criteria.city} check={{ for: "projects", criteria }} onSearch={search} />
        {/* As on the property search: the sliders button after the search bar opens the other filters (square on phones, as on rezide.in). */}
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={openDrawer}
          aria-label={drawerCount ? `Filters, ${drawerCount} applied` : "Filters"}
          className={cn(
            "relative flex size-10 shrink-0 items-center justify-center rounded-md border bg-white hover:border-black sm:size-[clamp(52px,3.55vw,62px)] short:size-12 sm:rounded-full sm:shadow-rez-sm",
            drawerCount ? "border-black" : "border-rez-smoke",
          )}
        >
          <Icon name="sliders" size={22} className="max-sm:size-[18px]" />
          {drawerCount > 0 && (
            <span className="absolute -top-2 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rez-mocaccino px-1 text-[10px] leading-none font-bold text-black sm:-top-0.5 sm:-right-0.5 sm:h-[18px] sm:min-w-[18px] sm:px-1 sm:text-[10px]">
              {drawerCount}
            </span>
          )}
        </button>
        </div>

        {/* Phones: rezide.in's "Active Search:" line, its chips in one scrolling row. */}
        {hasActiveSearch && (
          <div className="flex min-w-0 max-w-full items-center gap-2 overflow-x-auto px-1 pt-1 pb-2 whitespace-nowrap [scrollbar-color:#e1e1e6_transparent] [scrollbar-width:thin] [&>*]:shrink-0">
            <span className="shrink-0 text-xs font-medium sm:hidden">Active Search:</span>
            <SearchTermChips terms={terms} onRemove={removeTerm} className={CHIP} />
            {chips.map(({ k, v }) => (
              <RemovableChip
                size="sm"
                className={CHIP}
                key={`${k}:${v}`}
                label={labelOf(k, v)}
                onRemove={() => update(withValues(k, valuesOf(criteria, k).filter((x) => x !== v)))}
              >
                {labelOf(k, v)}
              </RemovableChip>
            ))}
            {moreChips.map((chip) => (
              <RemovableChip size="sm" className={CHIP} key={chip.id} label={chip.label} onRemove={() => update(chip.remove)}>
                {chip.label}
              </RemovableChip>
            ))}
            <Button variant="link" className="text-[11px] sm:text-xs" onClick={clearAll}>
              Clear all
            </Button>
          </div>
        )}

        <div className="flex min-w-0 flex-col gap-3 border-t border-rez-smoke pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 sm:pt-2 short:sm:pt-1.5">
          <p className="text-sm text-rez-graphite sm:text-[clamp(14px,0.86vw,15px)]" aria-live="polite">
            {data ? (
              data.total ? (
                <>
                  Showing{" "}
                  <b className="text-black">
                    {(data.page - 1) * data.perPage + 1} – {Math.min(data.page * data.perPage, data.total)}
                  </b>{" "}
                  of <b className="text-black">{data.total}</b> {data.total === 1 ? "project" : "projects"}
                </>
              ) : (
                "No projects found"
              )
            ) : (
              "Loading projects…"
            )}
          </p>
          <div className="grid min-w-0 grid-cols-[minmax(64px,1fr)_minmax(calc((100%-theme(spacing.3))*0.6),max-content)] gap-3 sm:flex sm:flex-wrap sm:items-center sm:gap-4">
            <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-rez-graphite sm:flex-row sm:items-center sm:gap-2.5 sm:text-[clamp(14px,0.86vw,15px)]">
              Per page
              <SearchSelect size="sm" className="w-full min-w-0 justify-between gap-1 px-2.5 sm:w-auto sm:min-w-20 sm:gap-2 sm:px-3 sm:text-[clamp(14px,0.86vw,15px)] short:sm:data-[size=default]:h-9" value={criteria.perPage} onValueChange={(value) => update({ perPage: Number(value) })} aria-label="Projects per page">
                {PER_PAGE_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </SearchSelect>
            </label>
            <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-rez-graphite sm:flex-row sm:items-center sm:gap-2.5 sm:text-[clamp(14px,0.86vw,15px)]">
              Sort by
              <SearchSelect size="sm" className="w-full min-w-0 justify-between gap-1 px-2.5 text-xs sm:w-auto sm:gap-2 sm:px-3 sm:text-[clamp(14px,0.86vw,15px)] short:sm:data-[size=default]:h-9" value={criteria.sort} onValueChange={(value) => update({ sort: value as ProjectSortKey })} aria-label="Sort projects">
                {PROJECT_SORT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </SearchSelect>
            </label>
          </div>
        </div>

        <div aria-busy={query.isFetching}>
          {query.isError ? (
            <ErrorState message="The projects service didn't respond." onRetry={() => query.refetch()} />
          ) : query.isFetching || query.isPlaceholderData || !data ? (
            <div className="flex flex-col gap-4" aria-label="Loading projects">
              {[0, 1].map((i) => (
                <div key={i} className="grid animate-pulse gap-4 rounded-xl border border-rez-smoke p-4 sm:grid-cols-[1fr_2fr_1fr]">
                  <div className="h-[248px] rounded-lg bg-rez-cloud sm:h-52" />
                  <div className="space-y-4">
                    <div className="h-6 w-2/3 rounded bg-rez-cloud" />
                    <div className="h-20 rounded bg-rez-cloud" />
                  </div>
                  <div className="hidden rounded-lg bg-rez-cloud sm:block" />
                </div>
              ))}
            </div>
          ) : data.total === 0 ? (
            <EmptyState
              title="No projects match these filters."
              action={
                chips.length || moreChips.length || criteria.q ? (
                  <Button variant="secondary" onClick={clearAll}>
                    Clear search and filters
                  </Button>
                ) : null
              }
            >
              {terms.length ? (
                <>
                  We searched projects in <b className="text-black">{criteria.city}</b>
                  <MatchingTerms terms={terms} />. Try a different search, or remove some filters.
                </>
              ) : chips.length || moreChips.length
                ? "Try a different search, or remove some filters."
                : `No projects are listed in ${criteria.city} yet.`}
            </EmptyState>
          ) : (
            <>
              <ul className="flex flex-col gap-4">
                {data.items.map((p, i) => (
                  <li key={p.id}>
                    <ProjectCard project={p} priority={i < 2} fluid />
                  </li>
                ))}
              </ul>
              <Pagination page={data.page} pageCount={data.pageCount} onChange={(page) => update({ page }, { scroll: true })} />
            </>
          )}
        </div>
      </div>

      <CountedFilterDialog
        filterKey={dialogKey}
        open={openKey !== null}
        onOpenChange={(o) => !o && setOpenKey(null)}
        criteria={criteria}
        appliedTotal={appliedTotal}
        onApply={(values) => update(withValues(dialogKey, values))}
      />
      <CountedFilterDrawer open={drawerOpen} onOpenChange={setDrawerOpen} criteria={criteria} appliedTotal={appliedTotal} onApply={applyDrawer} />
    </div>
  );
}

/* ---------------- Live counts for unapplied choices ---------------- */

/**
 * Ticks closer together than this are one burst. The first tick after a pause is counted at once
 * (as rezide.in, which asks on every change); the rest of a burst is counted once it pauses.
 */
const COUNT_DELAY_MS = 150;

const sorted = (values: string[]) => [...values].sort();
const sameValues = (a: string[], b: string[]) => a.length === b.length && sorted(a).every((v, i) => v === sorted(b)[i]);

/** `undefined` survives the round trip through JSON as `null` (a cleared area must still clear it). */
const toKey = (patch: Partial<ProjectSearchCriteria> | null) => JSON.stringify(patch, (_, v: unknown) => (v === undefined ? null : v));
const fromKey = (key: string): Partial<ProjectSearchCriteria> | null => {
  const parsed = JSON.parse(key) as Record<string, unknown> | null;
  return parsed && Object.fromEntries(Object.entries(parsed).map(([k, v]) => [k, v === null ? undefined : v]));
};

/**
 * "Apply (N projects)" for a dialog's unapplied choice (FE-20).
 * - `patch` null means the choice is still the applied one: its total is already known, so no request.
 * - A single tick is counted at once; a quick run of ticks is counted when it pauses (useLeadingDebounce).
 * - A count the user has ticked past is cancelled (the query's abort signal), so it can't delay the next.
 * - Counts are cached (projectQueries.count): a choice counted in the last minute shows at once, with no request.
 * It lives in the dialog's wrapper, not the page: a tick re-renders the dialog, never the result cards.
 */
function useDraftCount(criteria: ProjectSearchCriteria, patch: Partial<ProjectSearchCriteria> | null, open: boolean, appliedTotal: number | undefined) {
  const key = toKey(patch);
  const settledKey = useLeadingDebounce(key, COUNT_DELAY_MS);
  const settling = settledKey !== key;
  const settled = useMemo(() => fromKey(settledKey), [settledKey]);
  const current = useMemo(() => fromKey(key), [key]);
  const unchanged = patch === null && appliedTotal !== undefined;
  // Only reads the cache: the count of the choice as ticked, if it was counted in the last minute.
  const cached = useQuery({ ...projectQueries.count({ ...criteria, ...current, page: 1 }), placeholderData: undefined, enabled: false });
  const preview = useQuery({
    ...projectQueries.count({ ...criteria, ...settled, page: 1 }),
    enabled: open && !settling && !unchanged,
  });
  if (unchanged) return { total: appliedTotal, loading: false };
  if (cached.data !== undefined && !cached.isStale) return { total: cached.data, loading: false };
  const loading = settling || preview.isFetching;
  return { total: loading ? undefined : preview.data, loading };
}

/** Status, Budget and Views (MultiSelectDialog) or Location (LocationDialog), with the live count. */
function CountedFilterDialog({
  filterKey,
  open,
  onOpenChange,
  criteria,
  appliedTotal,
  onApply,
}: {
  filterKey: FilterKey;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  criteria: ProjectSearchCriteria;
  appliedTotal: number | undefined;
  onApply: (values: string[]) => void;
}) {
  const selected = valuesOf(criteria, filterKey);
  const [draft, setDraft] = useState<string[]>(selected);
  // Each opening starts from the applied choice, as the dialogs' own drafts do.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(selected);
  }
  const patch = sameValues(draft, selected) ? null : withValues(filterKey, sorted(draft));
  const { total, loading } = useDraftCount(criteria, patch, open, appliedTotal);
  const applyLabel = () => (total === undefined ? "Apply" : `Apply (${pluralize(total, "project")})`);

  if (filterKey === "localities") {
    return (
      // Location works as on rezide.in: region tabs, localities loaded from the backend as the list scrolls.
      <LocationDialog
        open={open}
        onOpenChange={onOpenChange}
        city={criteria.city}
        selected={selected}
        onDraftChange={setDraft}
        onApply={onApply}
        applyLabel={applyLabel}
        countLoading={open && loading}
      />
    );
  }
  return (
    <MultiSelectDialog
      open={open}
      onOpenChange={onOpenChange}
      title={LABELS[filterKey]}
      groups={groupsFor(filterKey)}
      selected={selected}
      onDraftChange={setDraft}
      onApply={onApply}
      applyLabel={applyLabel}
      countLoading={open && loading}
    />
  );
}

/** Arrays sorted, so the same choices made in another order share one count. */
const normalDrawer = (d: Partial<ProjectSearchCriteria>): Partial<ProjectSearchCriteria> =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) ? sorted(v.map(String)) : v]));

/** The Filters drawer, with its draft and live count kept here rather than in the page. */
function CountedFilterDrawer({
  open,
  onOpenChange,
  criteria,
  appliedTotal,
  onApply,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  criteria: ProjectSearchCriteria;
  appliedTotal: number | undefined;
  onApply: (draft: Partial<ProjectSearchCriteria>) => void;
}) {
  // The drawer's unapplied choices; they reach the search only on "Show N projects".
  const [draft, setDraft] = useState<Partial<ProjectSearchCriteria>>(() => drawerValues(criteria));
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(drawerValues(criteria));
  }
  const normal = normalDrawer({ ...drawerValues(criteria), ...draft });
  const patch = toKey(normal) === toKey(normalDrawer(drawerValues(criteria))) ? null : normal;
  const { total, loading } = useDraftCount(criteria, patch, open, appliedTotal);
  return (
    <ProjectFilterDrawer
      open={open}
      onOpenChange={onOpenChange}
      criteria={{ ...criteria, ...draft, page: 1 }}
      update={(p) => setDraft((d) => ({ ...d, ...p }))}
      total={total}
      pending={loading}
      onApply={() => onApply(draft)}
    />
  );
}
