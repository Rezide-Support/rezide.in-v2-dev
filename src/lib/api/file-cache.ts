import "server-only";
import { apiOrigin } from "@/lib/api/origins";

/*
 * Backend uploads (e.g. developer logos) for GET /api/files/{key}. The backend sends uploads with
 * no Content-Type, and browsers won't show an SVG in an <img> without `image/svg+xml` (Lodha
 * Group's logo is an SVG), so the type is read from the file's first bytes. Only images are
 * passed on.
 *
 * Incident review FE-21: each image is downloaded once and kept in server memory for a day (it
 * used to be downloaded from the backend for every new visitor), files are size-limited while
 * they're read (one large file could fill server memory), and the download has a timeout.
 */

/** A file key as the backend names uploads. */
export const FILE_KEY = /^[a-f0-9]{16,64}$/i;

/** The largest file passed on. Logos are a few KB; this stops one file filling server memory. */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** A backend download that takes longer than this is abandoned. */
const FETCH_TIMEOUT_MS = 10_000;
/** How long an image is kept in server memory (browsers already keep it this long). */
const CACHE_TTL_MS = 24 * 60 * 60_000;
/** Memory all kept images may use together; the least recently used go first. */
const MAX_CACHE_BYTES = 20 * 1024 * 1024;

/** The image type, from the file's first bytes. */
function sniff(bytes: Uint8Array): string | null {
  const head = (n: number) => Array.from(bytes.slice(0, n));
  const starts = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (starts([0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (starts([0x52, 0x49, 0x46, 0x46]) && String.fromCharCode(...head(12).slice(8)) === "WEBP") return "image/webp";
  const text = new TextDecoder().decode(bytes.slice(0, 512)).trimStart().toLowerCase();
  if (text.startsWith("<svg") || (text.startsWith("<?xml") && text.includes("<svg"))) return "image/svg+xml";
  return null;
}

export type FileResult = { ok: true; body: Uint8Array; type: string } | { ok: false; status: number; text: string };
type Entry = { value: Promise<FileResult>; doneAt?: number; bytes: number };
type FileCache = { entries: Map<string, Entry>; bytes: number };
/** On globalThis so every route bundle in the process shares one cache. */
const CACHE_KEY = Symbol.for("rezide.fileCache.v1");
const store = globalThis as typeof globalThis & { [CACHE_KEY]?: FileCache };
const files: FileCache = (store[CACHE_KEY] ??= { entries: new Map(), bytes: 0 });

function forget(key: string) {
  const entry = files.entries.get(key);
  if (!entry) return;
  files.entries.delete(key);
  files.bytes -= entry.bytes;
}

/** The body, read up to MAX_FILE_BYTES; null when the file is larger (the rest isn't read). */
async function readCapped(response: Response): Promise<Uint8Array | null> {
  if (Number(response.headers.get("content-length")) > MAX_FILE_BYTES) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_FILE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function load(key: string): Promise<FileResult> {
  try {
    const upstream = await fetch(`${apiOrigin()}/v1/admin/file/upload/${key}`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!upstream.ok) {
      await upstream.body?.cancel();
      return { ok: false, status: 404, text: "Not found" };
    }
    const body = await readCapped(upstream);
    if (!body) return { ok: false, status: 413, text: "File too large" };
    const type = sniff(body);
    if (!type) return { ok: false, status: 415, text: "Not an image" };
    return { ok: true, body, type };
  } catch {
    return { ok: false, status: 502, text: "Upstream error" };
  }
}

/**
 * The image for `key`, downloaded once and kept in server memory for a day; requests that arrive
 * while it downloads share that download. Only images are kept: a failure is tried again next time.
 */
export function cachedFile(key: string, now = Date.now()): Promise<FileResult> {
  const hit = files.entries.get(key);
  if (hit && (hit.doneAt === undefined || now - hit.doneAt < CACHE_TTL_MS)) {
    // Least recently used order: a read moves the entry to the end.
    files.entries.delete(key);
    files.entries.set(key, hit);
    return hit.value;
  }
  forget(key);
  const value = load(key);
  const entry: Entry = { value, bytes: 0 };
  files.entries.set(key, entry);
  void value.then((result) => {
    if (files.entries.get(key) !== entry) return;
    if (!result.ok) {
      forget(key);
      return;
    }
    entry.doneAt = Date.now();
    entry.bytes = result.body.byteLength;
    files.bytes += entry.bytes;
    // Over the memory budget: drop the least recently used finished images.
    for (const [oldKey, old] of files.entries) {
      if (files.bytes <= MAX_CACHE_BYTES) break;
      if (old.doneAt !== undefined) forget(oldKey);
    }
  });
  return value;
}

/** Empties the cache (tests). */
export const resetFileCache = () => {
  files.entries.clear();
  files.bytes = 0;
};
