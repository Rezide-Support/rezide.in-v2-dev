"use client";

import Link from "next/link";
import { useState, type SVGProps } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building, Info, LayoutGrid, MapPin, Share, Share2, Video } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PROJECT_STATUS_LABEL } from "@/lib/constants";
import { validCoordinates } from "@/lib/listing-locality";
import { localityPath } from "@/lib/locality-url";
import { projectPath } from "@/lib/project-url";
import { cn } from "@/lib/utils";
import type { Project } from "@/types/models";
import { ErrorState } from "@/components/common/feedback";
import { HERO_IMAGES } from "@/content/media";
import { PropertyCard } from "@/features/properties/property-card";
import { Connectivity } from "@/features/properties/detail/connectivity";
import { ProjectBrochureButton } from "./project-file-buttons";
import { V1Title as SectionHeading, V1Toggle } from "./detail/v1-ui";
import { MediaGallery } from "@/features/properties/detail/media-gallery";
import { Rail } from "@/features/properties/detail/rail";
import { RecordView } from "@/features/properties/detail/record-view";
import { SaveActions, SaveIconButton } from "@/features/properties/detail/save-actions";
import { ProjectTransactions } from "./detail/project-transactions";
import { projectPlace } from "./project-place";
import { projectDeveloperHref } from "./developer-href";
import { projectSearchHref } from "@/features/search/criteria";
import { projectQueries } from "@/lib/queries";
import { AboutDeveloper } from "./detail/about-developer";
import { ConfigurationPlans, ProjectAmenities, ProjectSummary, ReraDetails } from "./detail/project-sections";
import { ProjectWideCard } from "./detail/project-wide-card";
import { ProjectCompare } from "@/features/compare/project-compare";
import { Button } from "@/components/ui/button";
import { VideoPlayer } from "./project-media";
import { ShareProjectButton } from "./share-project";
import { useSession } from "@/stores/session";

/** rezide.in's small square icon buttons beside the name on phones. */
/** Font Awesome 5 Photo Video (CC BY 4.0), as used in the legacy gallery. */
function formatViewLabel(label: string) {
  return label.replace(/\s*\/\s*/g, " / ").trim().replace(/\s+/gu, " ").toLowerCase()
    .replace(/(^|[^\p{L}\p{M}\p{N}'’])(\p{L})/gu, (_, separator: string, letter: string) => separator + letter.toUpperCase());
}

function PhotoVideoIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 640 512" fill="currentColor" className={cn(className, "text-muted-foreground")} {...props}>
      <path d="M608 0H160a32 32 0 0 0-32 32v96h160V64h192v320h128a32 32 0 0 0 32-32V32a32 32 0 0 0-32-32zM232 103a9 9 0 0 1-9 9h-30a9 9 0 0 1-9-9V73a9 9 0 0 1 9-9h30a9 9 0 0 1 9 9zm352 208a9 9 0 0 1-9 9h-30a9 9 0 0 1-9-9v-30a9 9 0 0 1 9-9h30a9 9 0 0 1 9 9zm0-104a9 9 0 0 1-9 9h-30a9 9 0 0 1-9-9v-30a9 9 0 0 1 9-9h30a9 9 0 0 1 9 9zm0-104a9 9 0 0 1-9 9h-30a9 9 0 0 1-9-9V73a9 9 0 0 1 9-9h30a9 9 0 0 1 9 9zm-168 57H32a32 32 0 0 0-32 32v288a32 32 0 0 0 32 32h384a32 32 0 0 0 32-32V192a32 32 0 0 0-32-32zM96 224a32 32 0 1 1-32 32 32 32 0 0 1 32-32zm288 224H64v-32l64-64 32 32 128-128 96 96z" />
    </svg>
  );
}

const SQUARE = "size-8 rounded-[8px] border border-gray-200 bg-white p-2 text-[#242424] hover:bg-gray-50 [&_svg]:size-4";
const RAIL_ARROWS = "[&>button:first-child]:left-0 [&>button:last-child]:right-0";
/**
 * Similar / Nearby rails, as on rezide.in: from md up, 32px arrows sit outside the card in a
 * 48px margin (16px from it), and an arrow that can't be used fades to 50% instead of hiding.
 */
const OUTSIDE_ARROWS = cn(RAIL_ARROWS, "md:px-12 max-md:[&>button]:hidden [&>button]:size-8 [&>button:disabled]:opacity-50");

/**
 * Phones only, as rezide.in's project page: grey status chips (status, possession, RERA on tap),
 * then the address with a Google Maps link.
 */
function PhoneFacts({ project: p, mapsHref }: { project: Project; mapsHref?: string }) {
  const reraIds = p.reraIds ?? (p.reraId && !/^na$/i.test(p.reraId) ? [p.reraId] : []);
  const chip = "rounded-sm bg-gray-100 px-3 py-1 text-xs font-medium text-gray-600";
  return (
    <div className="flex flex-col gap-4 min-[431px]:hidden">
      <ul className="flex flex-wrap gap-2">
        <li className={chip}>{PROJECT_STATUS_LABEL[p.status]}</li>
        {/^(Possession|Completed) /.test(p.possessionLabel) && <li className={chip}>{p.possessionLabel}</li>}
        {reraIds.length > 0 && (
          <li>
            <Popover>
              <PopoverTrigger className={cn(chip, "flex items-center gap-2")}>
                RERA <Info className="size-3 text-black" aria-hidden />
                <span className="sr-only">ids of {p.name}</span>
              </PopoverTrigger>
              <PopoverContent className="w-auto max-w-[80vw] bg-black text-white ring-0">{reraIds.join(", ")}</PopoverContent>
            </Popover>
          </li>
        )}
      </ul>
      {p.address && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-bold text-black uppercase">Address</p>
          <p className="text-xs">{p.address}</p>
          {mapsHref && <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="self-start text-xs text-[#0077B6] hover:underline">
            <MapPin className="mr-1 inline-block size-4" aria-hidden />
            On Google Maps
          </a>}
        </div>
      )}
    </div>
  );
}

/** Project detail page body, laid out like the v1 project page. */
export function ProjectDetailView({ id }: { id: string }) {
  const { data, isError, refetch } = useQuery(projectQueries.detail(id));
  const { session } = useSession();
  const [unitIntent, setUnitIntent] = useState<"buy" | "rent">("buy");
  if (isError && !data) return <ErrorState className="m-8" message="This project couldn't be loaded." onRetry={() => refetch()} />;
  if (!data) return null;
  const { project: p, listings, similar = [], nearby = [], developer } = data;
  const units = listings.filter(listing => listing.intent === unitIntent);
  const path = projectPath(p);
  const [latitude, longitude] = p.coords;
  const mapsHref = (latitude || longitude) && validCoordinates(latitude, longitude)
    ? `https://www.google.com/maps?q=${latitude},${longitude}`
    : undefined;
  const locationDisplay = projectPlace(p);
  const mobileLocation = p.subRegion || p.locality || p.city;

  return (
    <div className="w-full min-w-0 px-2 pb-20">
      {session && <RecordView listingId={p.id} intent="project" />}
      <div className="mx-auto flex w-full min-w-0 max-w-[1400px] flex-col px-2 md:px-8">
        {/* ---------- Title + gallery + highlights ---------- */}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-x-4 max-lg:gap-y-2 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)] lg:py-5">
          <div className="contents lg:block lg:min-w-0">
            <header className="order-2 flex min-w-0 flex-col gap-4 bg-white py-6 min-[431px]:max-md:hidden md:order-none md:mb-3 md:w-[50vh] md:max-w-full md:gap-1 md:py-0">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-lg font-semibold md:text-xl lg:text-2xl">{p.name}</h1>
                {/* Phones: rezide.in's Share · Compare · Shortlist as small square icon buttons beside the name. */}
                <div className="flex shrink-0 gap-2 min-[431px]:hidden">
                  <ShareProjectButton project={p}>
                    <Button type="button" variant="ghost" size="icon" aria-label={`Share ${p.name}`} className={SQUARE}>
                      <Share className="size-4" aria-hidden />
                    </Button>
                  </ShareProjectButton>
                  <SaveIconButton list="compare" kind="project" id={p.id} title={p.name} className={cn(SQUARE, "aria-pressed:text-green-500 aria-pressed:[&_svg]:fill-green-500")} />
                  <SaveIconButton list="shortlist" kind="project" id={p.id} title={p.name} className={cn(SQUARE, "aria-pressed:text-red-500")} />
                </div>
              </div>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-rez-graphite max-md:gap-x-1.5 max-md:text-sm max-md:font-medium max-md:text-[#6D6D6D] sm:text-base">
                {p.developer && (
                  <span className="md:hidden">
                    {/* As rezide.in: the developer's page (the same one "Builder Details" opens). */}
                    <Link href={projectDeveloperHref(p)} className="text-blue-500 hover:underline">
                      {p.developer}
                    </Link>{" "}
                    •
                  </span>
                )}
                <span className="hidden md:inline">{locationDisplay}</span>
                {mapsHref ? (
                  <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="md:hidden">
                    {mobileLocation}
                  </a>
                ) : <span className="md:hidden">{mobileLocation}</span>}
              </p>
              <PhoneFacts project={p} mapsHref={mapsHref} />
            </header>
            <MediaGallery
              // Used only in the photos' alt text and screen-reader labels: "Suraj Nova, Mahim, Mumbai".
              title={[p.name, p.subRegion || p.locality, p.city].filter(Boolean).join(", ")}
              // As rezide.in: every tab shows (an empty one says so); each photo's label runs along its bottom.
              showEmptyTabs
              projectLayout
              className="min-w-0 max-md:order-first"
              tabs={[
                { value: "photos", label: "Photos", icon: PhotoVideoIcon, images: p.images, captions: p.imageCaptions, empty: "Photos haven't been added yet." },
                {
                  value: "video",
                  label: "Video",
                  icon: Video,
                  images: [],
                  empty: "There's no project video yet.",
                  // As on rezide.in: the project's YouTube video (or CDN file) plays here.
                  // Without one, rezide.in's dark "No video available" box.
                  content: p.videoUrl ? (
                    <VideoPlayer url={p.videoUrl} title={p.name} className="h-[280px] rounded-lg min-[431px]:h-[580px]" />
                  ) : (
                    <div className="flex h-[280px] items-center justify-center bg-zinc-900 md:h-[580px]">
                      <p className="text-base text-white">No video available</p>
                    </div>
                  ),
                },
                { value: "amenities", label: "Amenities", icon: PhotoVideoIcon, images: p.amenityImages ?? [], captions: p.amenityImageCaptions, empty: "No amenity photos yet." },
                {
                  value: "plans", label: "Project Plans", phoneLabel: "Plans", icon: LayoutGrid, images: p.planImages ?? [], captions: p.planImageCaptions,
                  empty: "The developer hasn't shared master or site plans yet.",
                },
                {
                  value: "views",
                  label: "Views",
                  icon: Building,
                  images: p.viewImages ?? [],
                  empty: "The developer hasn't shared the views yet.",
                  // As on rezide.in: the apartments' views as cards, four to a row.
                  content: p.views.length ? (
                    <ul className="mt-4 grid grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-4" aria-label={`Views from ${p.name}`}>
                      {p.views.map((v) => (
                        <li key={v} className="flex min-h-[100px] min-w-0 items-center justify-center rounded-xl border border-rez-smoke bg-white px-3 py-4 text-center text-sm shadow-sm sm:p-5 lg:text-lg">
                          <span className="min-w-0 [overflow-wrap:anywhere]">{formatViewLabel(v)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : undefined,
                },
              ]}
            />

          </div>
          <div className="contents lg:grid lg:min-h-[720px] lg:min-w-0 lg:grid-rows-[auto_minmax(0,1fr)] lg:gap-2 lg:[contain:size]">
            <SaveActions
              kind="project"
              id={p.id}
              title={p.name}
              path={path}
              className="order-3 hidden min-w-0 justify-between [&_svg]:size-4 [&_button:not([aria-pressed=true])_svg]:text-rez-graphite min-[431px]:flex min-[431px]:max-lg:flex-wrap lg:order-none lg:gap-0 lg:[&>button]:gap-1 lg:max-xl:[&>button]:px-0 lg:max-xl:[&>button]:text-xs lg:max-xl:[&_svg]:size-3.5 xl:[&>button]:px-1"
              share={
                <ShareProjectButton project={p}>
                  <Button variant="secondary" className="h-10 border-transparent px-2.5 font-medium hover:bg-black/[0.06]">
                    <Share2 className="size-[18px]" aria-hidden />
                    Share
                  </Button>
                </ShareProjectButton>
              }
            />
            <aside className="order-4 mt-2 flex min-h-0 min-w-0 flex-col gap-1 rounded-lg border-y border-[#BDBDBD] pt-5 pb-6 sm:max-lg:h-[720px] md:border md:bg-[#FAFAF9] md:pt-2 lg:order-none lg:mt-0 lg:px-4">
              <div className="flex flex-col md:mb-4 md:border-b md:border-rez-smoke md:pb-4">
                <h2 className="mb-1 text-xl font-semibold uppercase md:text-2xl">Project highlights</h2>
                {/* Phones show the address in the header instead (PhoneFacts), as rezide.in does. */}
                <p className="hidden text-xs text-rez-arsenic min-[431px]:block">{p.address ?? `${p.locality}, ${p.city}`}</p>
                {/* As rezide.in: Google Maps at the project's coordinates, in a new tab. */}
                {mapsHref && <a
                  href={mapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 hidden self-start text-sm font-semibold text-[#2a5bd7] hover:underline min-[431px]:block"
                >
                  View on Map
                </a>}
              </div>
              <ul className="flex min-h-0 flex-col gap-2.5 pr-3 [scrollbar-color:transparent_transparent] [scrollbar-width:thin] hover:[scrollbar-color:#e1e1e6_transparent] sm:overflow-y-auto sm:max-lg:max-h-[430px]">
                {(p.highlights ?? [p.configurations, p.possessionLabel]).map((h) => (
                  <li key={h} className="flex items-start gap-2 text-sm leading-5 text-rez-arsenic">
                    <span aria-hidden className="mt-[7px] size-1.5 shrink-0 rounded-full bg-rez-arsenic" />
                    {h}
                  </li>
                ))}
              </ul>
              <div className="mt-auto shrink-0 border-t border-rez-smoke pt-4">
                <ProjectBrochureButton variant="outline" className="w-full rounded-md" projectId={p.id} brochureId={p.projectBrochureId} />
              </div>
            </aside>
          </div>
        </div>

        <div className="flex min-w-0 flex-col">
          <ProjectSummary project={p} />
          <ConfigurationPlans project={p} />
          <ProjectAmenities project={p} />

          <section id="connectivity" aria-labelledby="conn-heading" className="flex scroll-mt-24 flex-col gap-2 py-10 lg:gap-10">
            <SectionHeading id="conn-heading">
              <span className="lg:hidden">Landmarks</span>
              <span className="hidden lg:inline">Connectivity &amp; landmarks</span>
            </SectionHeading>
            <Connectivity
              name={p.name}
              locality={p.locality}
              coords={p.coords}
              groups={p.landmarks}
              photo={p.localityPhoto ?? HERO_IMAGES[p.status].src}
              live
              // As rezide.in: the photo opens the locality's own page (in a new tab).
              exploreHref={p.localityId ? localityPath({ id: p.localityId, slug: p.localitySlug }) : projectSearchHref({ city: p.city, localities: [p.locality] })}
              exploreNewTab={!!p.localityId}
            />
          </section>

          <ReraDetails project={p} />

          {/* Turning this section back on: also set SHOW_PROJECT_UNITS in src/services/projects.ts, or `listings` stays empty. */}
          {/* {listings.length > 0 && (
            <section aria-labelledby="units-heading" className="flex min-w-0 flex-col py-10">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <SectionHeading id="units-heading" className="max-lg:text-xl">
                  Available apartments<span className="hidden lg:inline"> in {p.name}</span>
                </SectionHeading>
                <V1Toggle label="Listing type" value={unitIntent} onChange={setUnitIntent} options={[{ value: "buy", label: "Sale" }, { value: "rent", label: "Rent" }]} />
              </div>
              {units.length ? <Rail key={unitIntent} label={`Listings in ${p.name}`} className={cn("pt-5", RAIL_ARROWS)} itemClassName="w-5/6 min-[431px]:w-full md:w-[calc((100%-1rem)/2)] xl:w-[calc((100%-2rem)/3)]">
                {units.map((l) => (
                  <PropertyCard key={l.id} property={l} />
                ))}
              </Rail> : <p className="pt-5 text-sm text-rez-graphite">No {unitIntent === "buy" ? "sale" : "rental"} apartments available.</p>}
            </section>
          )} */}

          <ProjectTransactions projectId={p.id} name={p.name} path={path} />
          <AboutDeveloper project={p} stats={developer} />

          {similar.length > 0 && (
            <section aria-labelledby="similar-heading" className="flex flex-col gap-5 py-10">
              <SectionHeading id="similar-heading">Similar projects</SectionHeading>
              <Rail label="Similar projects" className={OUTSIDE_ARROWS} showMobileCounter>
                {similar.map((s) => (
                  <ProjectWideCard key={s.id} project={s} similar />
                ))}
              </Rail>
            </section>
          )}

          {nearby.length > 0 && (
            <section aria-labelledby="nearby-heading" className="flex flex-col py-10">
              <SectionHeading id="nearby-heading" className="mb-2 lg:my-10">Nearby projects</SectionHeading>
              <Rail label="Nearby projects" className={OUTSIDE_ARROWS} showMobileCounter>
                {nearby.map((s) => (
                  <ProjectWideCard key={s.id} project={s} />
                ))}
              </Rail>
            </section>
          )}

          {/* As on rezide.in: signed-in visitors compare projects here. */}
          {session && (
            <section aria-labelledby="compare-heading" className="flex flex-col py-5">
              <SectionHeading id="compare-heading" className="mb-2 lg:my-10">Compare project</SectionHeading>
              <ProjectCompare pinned={{ id: p.id, title: p.name }} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
