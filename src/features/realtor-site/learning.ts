export type LearningModuleSummary = { id: string; name: string; description: string; cover: string; parts: number };
export type Lesson = {
  id: string;
  title: string;
  cover: string;
  transcript: string;
  /** One video for every language; else `videos`, one each. "" when there is none. */
  video: string;
  videos: { language: string; url: string; duration: string }[];
};
export type LearningModule = {
  id: string;
  name: string;
  description: string;
  cover: string;
  parts: { id: string; title: string; lessons: Lesson[] }[];
  languages: { id: string; name: string }[];
};

/** A YouTube link's embed address, or null for any other link. */
export function youtubeEmbed(link: string): string | null {
  try {
    const url = new URL(link);
    const host = url.hostname.replace(/^(www|m)\./, "");
    const id = host === "youtu.be" ? url.pathname.slice(1) : host === "youtube.com" ? url.searchParams.get("v") : null;
    return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1` : null;
  } catch {
    return null;
  }
}
