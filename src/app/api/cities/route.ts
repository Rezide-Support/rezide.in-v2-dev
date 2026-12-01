import { serverCityMaster } from "@/services/locations";

/**
 * GET /api/cities: the backend's city master (id and name per city), from this server's copy,
 * which is read from the backend at most once an hour per process and shared by every visitor
 * (the browser used to ask the backend for all of it directly, 5,000 rows a request).
 */
export async function GET() {
  try {
    const rows = await serverCityMaster();
    const data = rows.map((r) => ({ _id: r._id, value: r.value, label: r.label, name: r.name }));
    return Response.json({ data }, { headers: { "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400" } });
  } catch {
    return Response.json({ message: "Couldn't load cities." }, { status: 502 });
  }
}
