import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getLearningModules } from "@/features/realtor-site/learning.server";
import { LearningIntroVideo } from "@/features/realtor-site/learning-intro-video";
import { JsonLd } from "@/features/realtor-site/json-ld";
import { realtorMetadata, type RealtorPageMeta } from "@/features/realtor-site/metadata";
import { REALTOR_PATHS, learningModulePath } from "@/features/realtor-site/paths";
import { modulesJsonLd, pageJsonLd } from "@/features/realtor-site/seo";

const META: RealtorPageMeta = {
  title: "Learning Center: Real Estate Broker Training",
  description: "Free lessons for real-estate brokers in India: the broking industry, how technology is changing it, and how to use Rezide, organised by topic.",
  path: REALTOR_PATHS.learning,
};
export const metadata = realtorMetadata(META);

async function Modules() {
  await connection();
  const modules = await getLearningModules().catch(() => null);
  if (!modules?.length) return <p className="py-8 text-center text-sm text-[#6d6d6d]">{modules ? "Modules will be published here soon." : "We couldn’t load the modules right now. Please try again in a moment."}</p>;
  return (
    <>
    <JsonLd data={pageJsonLd({ ...META, type: "CollectionPage", about: { "@type": "Thing", name: "Real-estate broking" }, extra: [modulesJsonLd(modules)] })} />
    <ul className="grid grid-cols-1 gap-x-12 gap-y-12 md:grid-cols-2">
      {modules.map((m) => (
        <li key={m.id} className="flex min-w-0 flex-col">
          {m.cover && <div className="relative mb-6 aspect-[2/1] w-full overflow-hidden rounded-[6px]"><Image src={m.cover} alt="" fill sizes="(min-width: 768px) 560px, 100vw" className="object-cover" /></div>}
          <h3 className="mb-3 text-base font-bold text-[#242424]">{m.name}</h3>
          <p className="mb-5 line-clamp-3 text-sm leading-6 text-[#545454]">{m.description}</p>
          <p className="mt-auto flex justify-between border-y border-[#eaeaea] py-5 text-sm text-[#545454]"><span>Total modules</span><span>{m.parts}</span></p>
          <Link href={learningModulePath(m.id)} aria-label={`Start ${m.name}`} className="mt-5 self-start rounded-[6px] bg-black px-4 py-2 text-sm text-white hover:bg-black/85">Start</Link>
        </li>
      ))}
    </ul>
    </>
  );
}

export default function LearningCenterPage() {
  return (
    <>
      <div className="bg-[#faf6f1] pb-10">
        <LearningIntroVideo />
        <div className="mx-auto max-w-4xl px-4 pt-6 text-center">
          <h1 className="mb-4 text-2xl font-semibold sm:text-3xl md:text-4xl">The Learning Center</h1>
          <p className="mx-auto max-w-2xl text-sm leading-6 text-[#6d6d6d] md:text-base">Access over 100 “How To” video demos, organized by topics. Browse relevant topics and video titles that best address what you are looking for.</p>
        </div>
      </div>
      <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 lg:px-10 xl:px-16">
        <h2 className="mb-8 border-b border-[#cdcdcd] pb-5 text-center text-xl font-semibold sm:text-2xl md:text-left md:text-3xl">Choose a module to learn more</h2>
        <Suspense fallback={<p className="py-8 text-center text-sm text-[#6d6d6d]">Loading modules…</p>}><Modules /></Suspense>
      </section>
    </>
  );
}
