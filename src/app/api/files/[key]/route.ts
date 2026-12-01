import { cachedFile, FILE_KEY } from "@/lib/api/file-cache";

/**
 * GET /api/files/{key}
 *
 * A backend upload (e.g. a developer logo), re-served with the right image Content-Type.
 * The backend sends uploads with no Content-Type, and browsers won't show an SVG in an <img>
 * without `image/svg+xml` (Lodha Group's logo is an SVG). Only images are passed on.
 * Downloads, limits and the server cache: src/lib/api/file-cache.ts.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/files/[key]">) {
  const { key } = await params;
  if (!FILE_KEY.test(key)) return new Response("Not found", { status: 404 });
  const result = await cachedFile(key);
  if (!result.ok) return new Response(result.text, { status: result.status });
  // A copy: the cached bytes are shared by every request.
  return new Response(result.body.slice(), {
    headers: {
      "Content-Type": result.type,
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      // An SVG opened on its own must not run scripts on this site.
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
