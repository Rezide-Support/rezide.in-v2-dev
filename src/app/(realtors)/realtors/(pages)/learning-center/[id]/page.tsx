import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { JsonLd } from "@/features/realtor-site/json-ld";
import type { LearningModule } from "@/features/realtor-site/learning";
import { getLearningModule } from "@/features/realtor-site/learning.server";
import { LearningModuleView } from "@/features/realtor-site/learning-module";
import { realtorMetadata } from "@/features/realtor-site/metadata";
import { REALTOR_PATHS, learningModulePath } from "@/features/realtor-site/paths";
import { moduleDescription, moduleJsonLd, moduleTitle, pageJsonLd } from "@/features/realtor-site/seo";

type Props = PageProps<"/realtors/learning-center/[id]">;

const moduleMeta = (m: LearningModule) => ({ title: `${moduleTitle(m.name)} · Learning Center`, description: moduleDescription(m), path: learningModulePath(m.id) });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const found = await getLearningModule(id).catch(() => null);
  if (!found) return { title: "Learning Center", robots: { index: false } };
  return realtorMetadata(moduleMeta(found));
}

async function Module({ params }: Pick<Props, "params">) {
  await connection();
  const { id } = await params;
  const found = await getLearningModule(id);
  if (!found) notFound();
  return (
    <>
      <JsonLd data={pageJsonLd({ ...moduleMeta(found), title: moduleTitle(found.name), parents: [{ name: "Learning Center", path: REALTOR_PATHS.learning }], about: { "@type": "Thing", name: "Real-estate broking" }, extra: [moduleJsonLd(found)] })} />
      <LearningModuleView module={found} />
    </>
  );
}

export default function LearningModulePage({ params }: Props) {
  return (
    <Suspense fallback={<p className="px-4 py-24 text-center text-sm text-[#6d6d6d]">Loading…</p>}>
      <Module params={params} />
    </Suspense>
  );
}
