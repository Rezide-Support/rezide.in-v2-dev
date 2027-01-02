"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Icon } from "@/components/brand/icon";
import { LinkTabs } from "@/components/common/link-tabs";
import { Button } from "@/components/ui/button";
import {
  defaultProjectCriteria,
  defaultPropertyCriteria,
  projectSearchHref,
  propertySearchHref,
} from "@/features/search/criteria";
import { useSearchSuggestions, type SuggestionCheck } from "@/features/search/use-search-suggestions";
import { isSymbolOnlySearch, SYMBOL_ONLY_SEARCH_ERROR } from "@/features/search/search-term";
import { HeroSuggestions } from "@/features/search/hero-suggestions";
import { usePauseOffscreen } from "@/lib/use-pause-offscreen";
import { CATEGORIES, PROJECT_STATUS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { SearchSuggestion, SuggestionKind, SuggestionScope } from "@/services/locations";
import {
  parseProjectsHomePath,
  parsePropertiesHomePath,
  projectsHomeHref,
  propertiesHomeHref,
} from "@/lib/home-routes";
import { HERO_IMAGES, heroLoader, type HeroKey } from "@/content/media";
import { usePreferredCity } from "@/stores/preferences";
import type { Intent, ProjectStatus, PropertyCategory } from "@/types/models";

/** Suggestions each hero search can act on (rezide.in's property search leaves realtors out). */
const PROPERTY_SUGGESTIONS: readonly SuggestionKind[] = [
  "subRegion",
  "locality",
  "project",
  "other",
];
const PROJECT_SUGGESTIONS: readonly SuggestionKind[] = [
  "project",
  "developer",
  "subRegion",
  "locality",
  "other",
];

/** `photo: null`: the same dark background without a photo, for the placeholders. */
function HeroPhoto({ photo }: { photo: HeroKey | null }) {
  const hero = photo && HERO_IMAGES[photo];
  return (
    <div className="hero-photo absolute inset-0 overflow-hidden">
      {/* Keyed so only the active photo is requested; the fade replays when the tab changes. */}
      {hero && (
        <div
          key={photo}
          className="hero-photo-frame absolute inset-0 animate-in duration-500 fade-in"
        >
          <Image
            src={hero.src}
            loader={heroLoader(hero.src)}
            alt=""
            fill
            priority
            sizes="100vw"
            quality={70}
            className="ken-burns object-cover grayscale"
          />
        </div>
      )}
      <div
        aria-hidden
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.42)_0%,rgba(0,0,0,.36)_50%,rgba(0,0,0,.48)_100%)]"
      />
      {/* No photo credit on any tab (properties or projects). */}
      {/* Photo credit, hidden for now:
      <a
        href={hero.href}
        target="_blank"
        rel="noopener noreferrer"
        className="absolute bottom-2 left-1.5 z-10 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white/90 hover:bg-black/85"
      >
        Photo by {hero.credit} on Unsplash
      </a>
      */}
    </div>
  );
}

/** Photo, headline and the white search card shared by both discovery heroes; `footer` sits under the card. */
function HeroShell({
  heroKey,
  title,
  children,
  footer,
  fluid = false,
  projectLayout = false,
  placeholder = false,
}: {
  heroKey: HeroKey;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Sizes follow the screen width (the projects home): smaller on laptops, full size on big monitors; phones unchanged. */
  fluid?: boolean;
  projectLayout?: boolean;
  /** No photo: the page's own hero is on its way (see PropertiesHeroView). */
  placeholder?: boolean;
}) {
  const section = useRef<HTMLElement>(null);
  usePauseOffscreen(section);
  return (
    <section
      ref={section}
      data-hero-category={heroKey}
      data-property-hero={CATEGORIES.some(category => category.id === heroKey) || undefined}
      className={cn(
        "relative flex min-h-[calc(420px*var(--property-space-scale,1))] items-center justify-center bg-rez-forest px-4 pt-12 pb-14 max-md:-mt-5 max-md:pt-[68px] md:px-8",
        projectLayout && "max-sm:px-2.5",
        fluid
          ? // The photo fills the screen below the 65px header (64px + 1px border) (taller only if the content needs it).
            "md:min-h-[calc(100svh-65px)] md:pt-[clamp(56px,5.2vw,88px)] md:pb-[clamp(48px,4.7vw,80px)]"
          : "md:min-h-[calc(560px*var(--property-space-scale,1))] md:pt-[calc(88px*var(--property-space-scale,1))] md:pb-20",
      )}
    >
      <HeroPhoto photo={placeholder ? null : heroKey} />
      <div
        className={cn(
          "hero-content relative flex w-full flex-col items-center gap-5",
          fluid ? "max-w-[860px] md:max-w-[clamp(700px,50vw,860px)] md:gap-[clamp(20px,1.6vw,28px)]" : "max-w-[min(100%,calc(860px*var(--property-space-scale,1)))] md:gap-7",
        )}
      >
        <h1
          className={cn(
            "text-center text-[max(12px,calc(36px*var(--property-type-scale,1)))] leading-[1.1] font-semibold tracking-[-0.02em] text-balance text-white",
            fluid ? "sm:text-[clamp(36px,3.65vw,64px)]" : "sm:text-[clamp(calc(40px*var(--property-type-scale,1)),calc(4.4vw*var(--property-type-scale,1)),calc(64px*var(--property-type-scale,1)))]",
          )}
        >
          {title}
        </h1>
        <div
          className={cn(
            "flex w-full flex-col gap-3 bg-white shadow-rez-lg max-sm:gap-2.5 max-sm:rounded-[20px]",
            fluid ? "rounded-[clamp(20px,1.4vw,24px)] p-[clamp(10px,0.7vw,12px)]" : "rounded-[24px] p-3",
            projectLayout && "max-sm:gap-3 max-sm:rounded-[32px] max-sm:p-3.5 max-[359px]:p-3",
          )}
        >
          {children}
        </div>
        {footer}
      </div>
    </section>
  );
}

const KIND_LABEL: Record<SuggestionKind, string> = {
  locality: "Locality",
  subRegion: "Area",
  project: "Project",
  developer: "Developer",
  realtor: "Realtor",
  other: "Place",
};

/**
 * Search field + button; `leading` sits before the field (the Buy/Rent switch).
 * Typing shows suggestions from the Rezide backend for `city`, limited to `kinds`;
 * picking one searches for it, as rezide.in's search bars do.
 */
function SearchRow({
  label,
  placeholder,
  leading,
  city,
  kinds,
  onSearch,
  fluid = false,
  scope = "all",
  projectLayout = false,
  check,
}: {
  label: string;
  placeholder: string;
  leading?: ReactNode;
  city: string;
  kinds: readonly SuggestionKind[];
  onSearch: (query: string) => void;
  /** "developer": the backend's list that also has builders (the project search, as rezide.in). */
  scope?: SuggestionScope;
  /** Field and button sizes follow the screen width (the projects home); phones unchanged. */
  fluid?: boolean;
  projectLayout?: boolean;
  /** The search a pick runs: suggested projects it would find nothing for are left out. */
  check?: SuggestionCheck;
}) {
  const [q, setQ] = useState("");
  const [invalidSearch, setInvalidSearch] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const listId = useId();
  const symbolOnly = isSymbolOnlySearch(q);
  const searchError = symbolOnly ? SYMBOL_ONLY_SEARCH_ERROR : invalidSearch ? "Enter a search term." : null;
  const { suggestions } = useSearchSuggestions(symbolOnly ? "" : q, { city, kinds, scope, check });
  const showList = open && !symbolOnly && suggestions.length > 0;

  const pick = (s: SearchSuggestion) => {
    setInvalidSearch(false);
    setQ("");
    setOpen(false);
    setActive(-1);
    onSearch(s.name);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (symbolOnly) return;
    if (showList && active >= 0 && suggestions[active])
      return pick(suggestions[active]);
    setOpen(false);
    setActive(-1);
    const query = q.trim();
    if (q && !query) {
      setInvalidSearch(true);
      return;
    }
    setInvalidSearch(false);
    setQ("");
    onSearch(query);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") return setOpen(false);
    if (!showList || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const step = e.key === "ArrowDown" ? 1 : -1;
    setActive((i) => (i + step + suggestions.length) % suggestions.length);
  };

  return (
    <>
    <form
      onSubmit={submit}
      role="search"
      aria-label={label}
      className={cn(
        "flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-2 sm:rounded-full sm:border sm:border-rez-smoke",
        fluid ? "sm:min-h-[clamp(54px,3.7vw,64px)] sm:p-[clamp(5px,0.35vw,6px)]" : "sm:min-h-16 sm:p-1.5",
      )}
    >
      {leading}
      <div className={cn("flex items-center rounded-full border border-rez-smoke p-1 max-sm:relative sm:contents", projectLayout && "max-sm:p-1.5")}>
        <div className="flex min-w-0 flex-1 items-center sm:relative">
          <span className={cn("flex pl-3 text-rez-graphite", projectLayout && "max-sm:pl-2 max-sm:text-rez-space")} aria-hidden>
            <Icon name="search" size={18} className={projectLayout ? "max-sm:size-5" : undefined} />
          </span>
          <label htmlFor={inputId} className="sr-only">
            {placeholder}
          </label>
          <input
            id={inputId}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setInvalidSearch(false);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            role="combobox"
            aria-invalid={!!searchError || undefined}
            aria-describedby={searchError ? errorId : undefined}
            aria-autocomplete="list"
            aria-expanded={showList}
            aria-controls={showList ? listId : undefined}
            aria-activedescendant={
              showList && active >= 0 ? `${listId}-${active}` : undefined
            }
            className={cn(
              "h-9 min-w-0 flex-1 bg-transparent px-2.5 text-[13px] outline-none placeholder:text-[#767a88] max-sm:placeholder:text-[12px] sm:px-3",
              fluid ? "sm:h-[clamp(42px,2.8vw,48px)] sm:text-[clamp(14px,0.9vw,15px)]" : "sm:h-12 sm:text-[max(12px,calc(15px*var(--property-type-scale,1)))]",
              projectLayout && "max-sm:truncate max-sm:placeholder:font-medium max-sm:placeholder:text-rez-space max-[359px]:px-1.5 max-[359px]:placeholder:text-[10px]",
            )}
          />
          {showList && (
            <HeroSuggestions
              id={listId}
              active={active}
              onPick={(index) => pick(suggestions[index])}
              items={suggestions.map((s) => ({
                key: `${s.kind}-${s.id || s.name}`,
                name: s.name,
                detail: [KIND_LABEL[s.kind], s.city].filter(Boolean).join(" · "),
                person: s.kind === "realtor",
              }))}
            />
          )}
        </div>
        <Button
          type="submit"
          disabled={symbolOnly}
          size="lg"
          className={cn(
            "shrink-0 max-sm:h-8 max-sm:px-3.5 max-sm:text-[12px] sm:ml-2",
            fluid ? "sm:h-[clamp(42px,2.8vw,48px)] sm:min-w-[clamp(120px,8vw,140px)] sm:text-[clamp(15px,0.95vw,16px)]" : "sm:min-w-[140px]",
            projectLayout && "max-sm:h-9 max-[359px]:px-3",
          )}
        >
          Search
        </Button>
      </div>
    </form>
    {searchError && <p id={errorId} role="alert" className="mt-2 px-3 text-xs font-medium text-destructive">{searchError}</p>}
    </>
  );
}

/** On phones the hero's tab sets become one underlined row, as in the design. */
const MOBILE_TABS = "max-sm:border-b max-sm:border-rez-smoke max-sm:[&>ul]:flex max-sm:[&>ul]:w-full max-sm:[&>ul]:flex-nowrap max-sm:[&>ul]:justify-between";
const MOBILE_TAB = "max-sm:h-8 max-sm:rounded-none max-sm:px-0.5 max-sm:text-[12px] max-sm:font-medium max-sm:text-rez-graphite max-sm:aria-[current=page]:bg-transparent max-sm:aria-[current=page]:font-bold max-sm:aria-[current=page]:text-black max-sm:aria-[current=page]:shadow-[inset_0_-2px_0_var(--rez-mocaccino)]";

/** The four promises under the property search card; homes and the commercial tabs differ. */
const TRUST_BADGES: Record<
  "homes" | "commercial" | "other" | "projects",
  readonly (readonly [string, string])[]
> = {
  homes: [
    // ["Real photos", "No fake listings"],
    // ["RERA-registered", "Realtors"],
    // ["NAR-India", "Members"],
    // ["Tech enabled", "On Rezide"],
  ],
  // Properties home, Offices to Land tabs (hidden for now).
  commercial: [
    // ["Real photos", "No fake listings"],
    // ["Owner-authorised", "Verified properties"],
    // ["RERA-registered", "All realtors"],
    // ["Tech enabled", "On Rezide"],
  ],
  // Projects home, Ready to Move and New Launches tabs (hidden for now).
  other: [
    // ["Real photos", "No fake listings"],
    // ["Owner-authorised", "Verified properties"],
    // ["RERA-registered", "All realtors"],
    // ["Tech enabled", "On Rezide"],
  ],
  projects: [
    // ["Curated Info.", "No fake listings"],
    // ["Recent Transactions", "Verified properties"],
    // ["RERA-registered", "All realtors"],
    // ["Tech enabled", "On Rezide"],
  ],
};

/** Solid white shield with a dark tick, as in the design. */
function TrustShield() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      aria-hidden
      className="mt-px shrink-0"
    >
      <path
        fill="#fff"
        d="M12 2 4 5v6.1c0 5 3.4 9.7 8 10.9 4.6-1.2 8-5.9 8-10.9V5l-8-3Z"
      />
      <path
        fill="none"
        stroke="#111"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m8.5 12 2.4 2.4 4.6-4.8"
      />
    </svg>
  );
}

function TrustBadges({ set }: { set: keyof typeof TRUST_BADGES }) {
  if (TRUST_BADGES[set].length === 0) return null; // all items commented out: render nothing, no empty gap
  const mobileBadges = set === "homes" ? TRUST_BADGES.other : TRUST_BADGES[set];
  return (
    <ul className="mt-1 grid w-full grid-cols-2 gap-x-3 gap-y-3 sm:mt-3 sm:flex sm:flex-wrap sm:justify-center sm:gap-x-9">
      {TRUST_BADGES[set].map(([title, sub], index) => (
        <li key={title} className="flex items-center gap-2 text-white">
          <TrustShield />
          <span className="flex flex-col leading-tight">
            <span className="text-[13px] font-semibold sm:text-[max(12px,calc(15px*var(--property-type-scale,1)))]">
              <span className="sm:hidden">{mobileBadges[index]?.[0]}</span>
              <span className="hidden sm:inline">{title}</span>
            </span>
            <span className="mt-0.5 text-[10px] text-white/70 sm:text-xs">
              <span className="sm:hidden">{mobileBadges[index]?.[1]}</span>
              <span className="hidden sm:inline">{sub}</span>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * `placeholder`: shown while the page's own hero is on its way. It has no photo: which page it is
 * isn't known yet, and a photo here was downloaded as well as the page's own (performance audit PERF-94).
 */
export function PropertiesHeroView({
  category,
  intent,
  placeholder,
}: {
  category: PropertyCategory;
  intent: Intent;
  placeholder?: boolean;
}) {
  const router = useRouter();
  const { city } = usePreferredCity();
  return (
    <HeroShell
      heroKey={category}
      placeholder={placeholder}
      title="Genuine Listings Only!"
      fluid
      footer={<TrustBadges set={category === "homes" ? "homes" : "commercial"} />}
    >
      <LinkTabs
        label="Property type"
        appearance="bare"
        tone="ink"
        wrap
        className={MOBILE_TABS}
        itemClassName={cn(MOBILE_TAB, "max-sm:border-b-2 max-sm:border-transparent max-sm:aria-[current=page]:border-rez-mocaccino max-sm:aria-[current=page]:shadow-none sm:h-[clamp(38px,2.3vw,40px)] sm:text-[clamp(14px,0.9vw,15px)]")}
        items={CATEGORIES.map((c) => ({
          href: propertiesHomeHref(c.id, intent),
          label: c.id === "homes" ? "Home" : c.label,
          active: c.id === category,
        }))}
      />
      <SearchRow
        label="Search properties"
        fluid
        placeholder={
          category === "homes"
            ? "Search locality, project or landmark"
            : "Search locality or landmark"
        }
        city={city}
        kinds={PROPERTY_SUGGESTIONS}
        // Only projects with listings for this tab (Sale / Rent and category).
        check={{ for: "properties", criteria: defaultPropertyCriteria({ city, intent, category }) }}
        onSearch={(q) =>
          router.push(propertySearchHref({ city, intent, category, q }))
        }
        leading={
          <LinkTabs
            label="Buy or rent"
            size="lg"
            className="w-full sm:w-auto max-sm:[&>ul]:flex max-sm:[&>ul]:w-full max-sm:[&_li]:flex-1"
            itemClassName="min-w-[76px] justify-center max-sm:h-9 max-sm:w-full max-sm:text-[13px] sm:h-[clamp(42px,2.8vw,48px)] sm:text-[clamp(14px,0.9vw,15px)]"
            items={[
              {
                href: propertiesHomeHref(category, "buy"),
                label: "Sale",
                active: intent === "buy",
              },
              {
                href: propertiesHomeHref(category, "rent"),
                label: "Rent",
                active: intent === "rent",
              },
            ]}
          />
        }
      />
    </HeroShell>
  );
}

/** Reads the tab from the URL. Render inside `<Suspense>`: the path is request data on dynamic routes. */
export function PropertiesHero() {
  const parsed = parsePropertiesHomePath(usePathname()) ?? {
    category: "homes",
    intent: "buy",
  };
  return (
    <PropertiesHeroView category={parsed.category} intent={parsed.intent} />
  );
}

/** `placeholder`: as in PropertiesHeroView. */
export function ProjectsHeroView({ status, placeholder }: { status: ProjectStatus; placeholder?: boolean }) {
  const router = useRouter();
  const { city } = usePreferredCity();
  return (
    <HeroShell
      heroKey={status}
      placeholder={placeholder}
      title="Homes Every Stage"
      fluid
      projectLayout
      footer={<TrustBadges set={status === "uc" ? "projects" : "other"} />}
    >
      <LinkTabs
        label="Project status"
        appearance="bare"
        tone="ink"
        wrap
        className={cn(MOBILE_TABS, "max-sm:border-b-0")}
        listClassName="max-sm:gap-2 max-sm:px-1.5"
        // Each tab takes its text's width plus an equal share of the rest, so "Under Construction" fits on one line.
        itemWrapClassName="max-sm:min-w-0 max-sm:flex-auto"
        itemClassName={cn(
          MOBILE_TAB,
          "max-sm:justify-center max-sm:whitespace-nowrap max-sm:text-[clamp(10px,3vw,12px)] max-sm:aria-[current=page]:shadow-none sm:h-[clamp(38px,2.3vw,40px)] sm:text-[clamp(14px,0.9vw,15px)]",
        )}
        items={PROJECT_STATUS.map((s) => ({
          href: projectsHomeHref(s.id),
          label: (
            <span className={cn("max-sm:relative", s.id === status && "max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-bottom-1.5 max-sm:after:h-0.5 max-sm:after:bg-rez-mocaccino")}>
              {s.label}
            </span>
          ),
          active: s.id === status,
        }))}
      />
      <SearchRow
        label="Search projects"
        placeholder="Search project, developer or locality"
        city={city}
        kinds={PROJECT_SUGGESTIONS}
        scope="developer"
        // Only projects of this tab's status (Under Construction, Ready to Move, New Launches).
        check={{ for: "projects", criteria: defaultProjectCriteria({ city, status: [status] }) }}
        fluid
        projectLayout
        onSearch={(q) =>
          router.push(projectSearchHref({ city, q, status: [status] }))
        }
      />
    </HeroShell>
  );
}

export function ProjectsHero() {
  return (
    <ProjectsHeroView status={parseProjectsHomePath(usePathname()) ?? "uc"} />
  );
}
