import "server-only";
import { uploadUrl } from "@/lib/api/origins";
import { ProxyError, upstream } from "@/lib/api/rezide-upstream";
import type { LearningModule, LearningModuleSummary, Lesson } from "./learning";

/* The Learning Center, written in Core Admin → Broker Corner → Learning Center: modules → parts → lessons. */

const TTL = 300;
const PAGE = "learning-center";
type Row = { _id: string; pageName?: string; name?: string; description?: string; cover?: string | null; sub_module_no?: number };
type RawLesson = {
  _id: string; title?: string; cover?: string | null; transcript?: string; video_link?: string;
  video?: { language: string; link?: string }[]; video_duration?: { language: string; duration?: string }[];
};

const list = async <T,>(path: string) => ((await upstream(`/brokerCorner/${path}`, undefined, TTL)) as { data?: T[] }).data ?? [];
const parts = async (moduleId: string, sort = "") => (await list<Row>(`subCategory?category=${moduleId}${sort}`)).filter((p) => p.pageName === PAGE);
const cover = (key?: string | null) => (key ? uploadUrl(key) : "");

export async function getLearningModules(): Promise<LearningModuleSummary[]> {
  const modules = (await list<Row>("category?sort=module_no")).filter((m) => m.pageName === PAGE);
  return Promise.all(modules.map(async (m) => ({ id: m._id, name: m.name ?? "", description: m.description ?? "", cover: cover(m.cover), parts: (await parts(m._id)).length })));
}

/** A module with its parts and lessons, or null when there is none with this id. */
export async function getLearningModule(id: string): Promise<LearningModule | null> {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  let record: Row;
  try {
    record = (await upstream(`/brokerCorner/category/${id}`, undefined, TTL)) as Row;
  } catch (error) {
    if (error instanceof ProxyError && error.status === 404) return null;
    throw error;
  }
  if (record._id !== id || record.pageName !== PAGE) return null;
  const [sections, languages] = await Promise.all([
    parts(id, "&sort=sub_module_no"),
    upstream("/repository/language?sort=name", undefined, TTL).then((r) => (r as { data?: Row[] }).data ?? [], () => []),
  ]);
  const withLessons = await Promise.all(
    sections.map(async (s) => ({
      id: s._id,
      title: `Module ${s.sub_module_no ?? ""}: ${s.name ?? ""}`,
      lessons: (await list<RawLesson>(`learningCentre?sort=course_no&subCategory=${s._id}&isDeleted=false`)).map(toLesson),
    })),
  );
  const used = new Set(withLessons.flatMap((s) => s.lessons.flatMap((l) => l.videos.map((v) => v.language))));
  return {
    id,
    name: record.name ?? "",
    description: record.description ?? "",
    cover: cover(record.cover),
    parts: withLessons,
    languages: languages.filter((l) => used.has(l._id)).map((l) => ({ id: l._id, name: l.name ?? "" })),
  };
}

const videoUrl = (link?: string) => (!link ? "" : /^https?:\/\//i.test(link) ? link : uploadUrl(link));

function toLesson(l: RawLesson): Lesson {
  return {
    id: l._id,
    title: l.title ?? "",
    cover: cover(l.cover),
    transcript: l.transcript ?? "",
    video: videoUrl(l.video_link),
    videos: (l.video ?? []).map((v) => ({ language: v.language, url: videoUrl(v.link), duration: l.video_duration?.find((d) => d.language === v.language)?.duration ?? "" })),
  };
}
