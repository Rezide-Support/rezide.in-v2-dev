"use client";

import Image from "next/image";
import { MapPin, User } from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProjectCard } from "@/features/projects/project-card";
import { cn } from "@/lib/utils";
import type { DeveloperPage } from "@/services/developers";
import type { DeveloperProjects } from "@/services/projects";
import type { Project } from "@/types/models";

/*
 * rezide.in's developer page (/developers/{id}), opened from a project's "Builder Details":
 * logo, name and city; Experience; the four project counts; About; Address (its popup),
 * Established In and Operating In; then "Projects By {developer}" in four tabs.
 */

/** A stat box, like the project page's cards: white, hairline border, soft shadow. */
const BOX = "rounded-xl border border-rez-smoke bg-white p-4 shadow-rez-sm sm:p-[18px]";

/** About, Address, Established In, Operating In: the project page's card titles (KEY FEATURES, VISIT DETAILS). */
const SUBHEADING = "mb-3 text-[15px] leading-tight font-semibold tracking-[0.02em] uppercase sm:text-[17px]";

function Stat({ label, value, className }: { label: string; value: string | number; className?: string }) {
  return (
    <div className={cn(BOX, className)}>
      <h3 className="text-[13px] text-rez-graphite">{label}</h3>
      <p className="mt-1 text-base font-bold text-black md:text-[17px]">{value}</p>
    </div>
  );
}

function NoProjects() {
  return (
    // As rezide.in: its open-box picture, large, with the message under it.
    <div className="mt-5 flex w-full flex-col items-center justify-center gap-3 py-6">
      {/* An animated GIF: the image optimiser would keep only its first frame. */}
      <Image src="/images/empty.gif" alt="" width={375} height={375} unoptimized className="h-auto w-full max-w-[375px]" />
      <p className="text-center font-semibold text-black">No projects found</p>
    </div>
  );
}

function ProjectList({ projects }: { projects: Project[] }) {
  if (!projects.length) return <NoProjects />;
  return (
    <ul className="my-5 grid gap-5">
      {projects.map((p, i) => (
        <li key={p.id}>
          <ProjectCard project={p} priority={i < 2} fluid />
        </li>
      ))}
    </ul>
  );
}

export function DeveloperView({ developer: d, experience, projects }: { developer: DeveloperPage; experience?: string; projects: DeveloperProjects }) {
  const [addressOpen, setAddressOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const tabs = [
    { value: "all-projects", label: "All Projects", count: projects.total, items: projects.all },
    { value: "ready-to-move", label: "Ready To Move", count: projects.rtm.length, items: projects.rtm },
    { value: "under-construction", label: "Under Construction", count: projects.uc.length, items: projects.uc },
    { value: "newly-launched", label: "Newly Launched", count: projects.nl.length, items: projects.nl },
  ];
  const title = `Projects By ${d.name.toUpperCase()}`;

  return (
    // As the project page: 1280px wide with the same side margins, and on tablets and laptops the whole page is
    // drawn a little smaller so it fits the screen like on a big monitor (full size from 1600px; phones unchanged).
    <div className="px-4 md:px-8 md:max-lg:[zoom:0.9] lg:max-[1439.98px]:[zoom:0.85] min-[1440px]:max-[1599.98px]:[zoom:0.92]">
    <div className="mx-auto w-full max-w-[1280px]">
      <section className="flex flex-col pt-6 md:pt-10">
        {/* Top bar: logo, name and city; Experience. */}
        <div className="flex flex-col gap-4 md:flex-row md:justify-between">
          <div className="flex flex-row items-center gap-4">
            <div className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-rez-smoke md:size-24">
              {d.logo && !logoFailed ? (
                <Image src={d.logo} alt={`${d.name} logo`} fill sizes="96px" priority className="object-contain p-2" onError={() => setLogoFailed(true)} />
              ) : (
                <User className="size-12 text-rez-steel" aria-hidden />
              )}
            </div>
            <div>
              <h1 className="text-lg leading-tight font-semibold tracking-[-0.01em] md:text-[28px]">{d.name}</h1>
              {d.place && (
                <p className="mt-1 flex items-center gap-1 text-sm text-rez-graphite">
                  <MapPin className="size-4" aria-hidden />
                  {d.place}
                </p>
              )}
            </div>
          </div>
          <div className={cn(BOX, "w-full md:w-1/2")}>
            <h2 className="text-[13px] font-normal text-rez-graphite">Experience</h2>
            <p className="mt-1 text-base font-bold text-black md:text-[17px]">{experience ?? "N/A"}</p>
          </div>
        </div>

        {/* Project counts. */}
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          <Stat label="All Projects" value={projects.total} />
          <Stat label="Ready to Move" value={projects.rtm.length} />
          <Stat label="Under Const." value={projects.uc.length} />
          <Stat label="Newly Launched" value={projects.nl.length} />
        </div>

        <div className="mt-10">
          <h2 className={SUBHEADING}>About</h2>
          <p className="text-sm leading-relaxed whitespace-pre-line text-rez-arsenic md:text-[15px]">{d.description}</p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          <div className="flex flex-col gap-2">
            <h2 className={SUBHEADING}>Address</h2>
            {d.addresses.length ? (
              <button type="button" onClick={() => setAddressOpen(true)} className="flex flex-wrap gap-x-1 text-left text-sm font-medium text-[#2a5bd7] capitalize hover:underline md:text-[15px]" aria-haspopup="dialog">
                {d.addresses.map((a, i) => (
                  <span key={`${a.type}-${i}`}>
                    {a.type}
                    {i === d.addresses.length - 1 ? "" : ","}
                  </span>
                ))}
              </button>
            ) : (
              <p className="text-sm font-medium md:text-[15px]">N/A</p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <h2 className={SUBHEADING}>Established In</h2>
            <p className="text-sm font-medium md:text-[15px]">{d.established ?? "N/A"}</p>
          </div>
          <div className="flex flex-col gap-2">
            <h2 className={SUBHEADING}>Operating In</h2>
            <p className="text-sm font-medium md:text-[15px]">{d.cities.length ? d.cities.join(", ") : "N/A"}</p>
          </div>
        </div>
      </section>

      {/* rezide.in's Address popup: one card per office. */}
      <Dialog open={addressOpen} onOpenChange={setAddressOpen}>
        <DialogContent className="max-w-[min(700px,calc(100%-2rem))] sm:max-w-[700px] md:rounded-2xl lg:rounded-3xl">
          <DialogTitle>Address</DialogTitle>
          <DialogDescription className="sr-only">{d.name}&apos;s offices.</DialogDescription>
          <div className="flex flex-wrap items-stretch gap-3">
            {d.addresses.map((a, i) => (
              <div key={`${a.type}-${i}`} className="min-w-[200px] flex-1 rounded-xl border border-rez-smoke p-6 shadow-rez-sm">
                <h3 className="mb-4 font-semibold capitalize">{a.type}</h3>
                <address className="text-sm leading-relaxed text-rez-graphite not-italic">
                  {a.line1 && <>{a.line1},<br /></>}
                  {a.line2 && <>{a.line2},<br /></>}
                  {[a.city, a.pincode].filter(Boolean).join(" - ")}
                </address>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <section aria-labelledby="developer-projects" className="flex flex-col items-center pt-10 pb-16">
        <Tabs defaultValue="all-projects" className="w-full items-center">
          <h2 id="developer-projects" className="pb-6 text-center text-base leading-tight font-semibold tracking-[-0.01em] uppercase md:text-[28px] lg:text-[32px]">
            {title}
          </h2>
          <div className="w-full max-w-4xl overflow-x-auto scrollbar-none">
            {/* The height goes on the same variant as the base TabsList's h-8, or that one wins and the pill overflows the outline. */}
            <TabsList className="grid h-10 group-data-horizontal/tabs:h-10 w-full min-w-[600px] grid-cols-4 gap-1 rounded-full border border-rez-smoke bg-transparent px-1 lg:min-w-0">
              {tabs.map((t) => (
                <TabsTrigger
                  key={t.value}
                  value={t.value}
                  className="h-8 rounded-full border-0 text-sm font-medium text-rez-graphite after:hidden hover:bg-rez-cloud hover:text-black hover:shadow-md data-active:bg-black data-active:text-white data-active:shadow-md data-active:hover:bg-black data-active:hover:text-white"
                >
                  <span className="flex items-center gap-x-2">
                    {t.label}
                    {t.count ? <span className="flex items-center justify-center rounded-full bg-rez-cloud px-2 text-xs font-semibold text-black">{t.count}</span> : null}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          {tabs.map((t) => (
            <TabsContent key={t.value} value={t.value} className="w-full">
              <ProjectList projects={t.items} />
            </TabsContent>
          ))}
        </Tabs>
      </section>
    </div>
    </div>
  );
}
