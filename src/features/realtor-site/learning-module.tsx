"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronDown, CircleCheck, Circle } from "lucide-react";
import { useState } from "react";
import { SearchSelect } from "@/components/common/search-select";
import { cn } from "@/lib/utils";
import { youtubeEmbed, type LearningModule, type Lesson } from "./learning";
import { REALTOR_PATHS } from "./paths";

function LessonVideo({ lesson, language }: { lesson: Lesson; language: string }) {
  const url = lesson.video || lesson.videos.find((v) => v.language === language)?.url || "";
  const frame = "aspect-video w-full overflow-hidden rounded-[6px] bg-black";
  if (!url) {
    return (
      <div className={cn(frame, "flex flex-col items-center justify-center gap-4 text-sm text-white")}>
        <Image src="/images/realtor-corner/player.png" alt="" width={102} height={74} />
        Video not available
      </div>
    );
  }
  const embed = youtubeEmbed(url);
  return embed ? (
    <iframe key={embed} title={lesson.title} src={embed} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className={cn(frame, "border-0")} />
  ) : (
    <video key={url} src={url} poster={lesson.cover || undefined} controls autoPlay playsInline aria-label={lesson.title} className={frame} />
  );
}

export function LearningModuleView({ module }: { module: LearningModule }) {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [language, setLanguage] = useState(module.languages[0]?.id ?? "");
  const [transcript, setTranscript] = useState(false);
  // Always in the page's HTML, so search and answer engines can read the lessons.
  const withText = module.parts.flatMap((p) => p.lessons).filter((l) => l.transcript.trim());
  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 md:px-8">
      <nav aria-label="Breadcrumb" className="pt-6 text-sm text-[#6a6a6a]">
        <Link href={REALTOR_PATHS.learning} className="hover:text-black hover:underline">Learning Center</Link> <span aria-hidden>/</span> <span aria-current="page">{module.name}</span>
      </nav>
      <div className="grid grid-cols-1 gap-8 pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)] lg:pt-8">
        <div className="min-w-0" aria-live="polite">
          <h1 className="mb-5 text-lg font-semibold text-[#242424] lg:text-2xl">{module.name}</h1>
          {lesson ? (
            <>
              <h2 className="mb-5 text-sm text-[#242424]"><span className="text-[#6a6a6a]">Title: </span>{lesson.title}</h2>
              <LessonVideo lesson={lesson} language={language} />
              {lesson.transcript && (
                <>
                  <button type="button" aria-expanded={transcript} onClick={() => setTranscript((open) => !open)} className="mt-5 text-sm font-medium text-[#0803ff] underline">{transcript ? "Hide transcript" : "View transcript"}</button>
                  {transcript && <p className="mt-5 text-sm leading-6 whitespace-pre-wrap text-[#6a6a6a]">{lesson.transcript}</p>}
                </>
              )}
            </>
          ) : (
            <>
              {module.cover && (
                <div className="relative mb-5 aspect-video w-full overflow-hidden rounded-[6px]">
                  <Image src={module.cover} alt="" fill sizes="(min-width: 1024px) 800px, 100vw" className="object-cover" priority />
                </div>
              )}
              <p className="text-sm leading-6 whitespace-pre-wrap text-[#6a6a6a]">{module.description}</p>
            </>
          )}
        </div>
        <div className="min-w-0">
          {module.languages.length > 0 && (
            <div className="mb-5 flex lg:justify-end">
              <SearchSelect size="sm" value={language} onValueChange={setLanguage} aria-label="Language">
                {module.languages.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </SearchSelect>
            </div>
          )}
          {module.parts.map((part) => (
            <section key={part.id}>
              <h2 className="border-b border-[#cdcdcd] py-3 text-base font-semibold text-[#242424]">{part.title}</h2>
              <ol className="border-b border-[#cdcdcd] py-3">
                {part.lessons.map((item, index) => {
                  const current = lesson?.id === item.id;
                  const duration = item.videos.find((v) => v.language === language)?.duration;
                  return (
                    <li key={item.id} className={cn("relative", index < part.lessons.length - 1 && "pb-6 before:absolute before:top-5 before:bottom-0 before:left-2 before:w-0.5 before:bg-[#afafaf]")}>
                      <button type="button" aria-current={current || undefined} onClick={() => { setLesson(item); setTranscript(false); }} className="flex items-start gap-5 text-left text-sm text-[#0803ff] hover:underline">
                        {current ? <CircleCheck className="size-[18px] shrink-0 fill-[#4de389] text-white" aria-hidden /> : <Circle className="size-[18px] shrink-0 text-black" aria-hidden />}
                        <span>{item.title}{duration ? ` (${duration})` : ""}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      </div>
      {withText.length > 0 && (
        <section aria-labelledby="transcripts" className="mt-12">
          <h2 id="transcripts" className="mb-2 text-lg font-semibold text-[#242424] lg:text-xl">Read the lessons</h2>
          {withText.map((l) => (
            <details key={l.id} className="group border-b border-[#eaeaea]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-sm font-semibold text-[#242424] [&::-webkit-details-marker]:hidden">
                <h3>{l.title}</h3>
                <ChevronDown className="size-4 shrink-0 text-[#6a6a6a] transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <p className="max-w-3xl pb-5 text-sm leading-6 whitespace-pre-wrap text-[#545454]">{l.transcript.trim()}</p>
            </details>
          ))}
        </section>
      )}
      <div className="my-10 space-y-2 border-t border-[#cdcdcd] pt-5 text-sm text-[#6a6a6a]">
        <p>Disclaimer: The information contained in this video is for informational purposes only and should not be construed as legal, financial or property investment advice. We do not take responsibility for any decision taken to appoint, deal with a real estate broker or property transaction based on content viewed on rezide.in or use of rezide app.</p>
        <p>While we strive to provide accurate information, the content presented may be subject to change. Please refer to our website or app for the latest updates. The videos may showcase content that is made available through integrations with third-party applications, and their availability is subject to those providers policies. The use of our All-in-one app may not guarantee specific results, and user success depends on various factors. These videos provide a general overview and may not cover all functionalities or specific use cases.</p>
      </div>
    </div>
  );
}
