import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { LiveRealtorProfile } from "@/features/realtors/live-profile";
import { decodeDirectorySegment } from "@/features/realtors/directory-model";
import { resolveLegacyProfile } from "@/features/realtors/legacy-profile";
import { DetailSkeleton } from "@/components/common/detail-skeleton";
export async function generateMetadata({params}:PageProps<"/brokers/[id]/[agent]">):Promise<Metadata>{const{id}=await params;return{title:`Realtor at ${decodeDirectorySegment(id)}`}}
async function Profile({params}:{params:PageProps<"/brokers/[id]/[agent]">["params"]}){const{id,agent}=await params;if(BACKEND_ID_PATTERN.test(id)){const url=await resolveLegacyProfile(id,agent);if(!url)notFound();permanentRedirect(url)}return (
  <LiveRealtorProfile firmName={decodeDirectorySegment(id)} personId={decodeDirectorySegment(agent)}/>
)}
export default function Page({params}:PageProps<"/brokers/[id]/[agent]">){return <Suspense fallback={<DetailSkeleton/>}><Profile params={params}/></Suspense>}
