/** Accept direct arrays or the backend's { data: [] } envelope; malformed payloads become empty rails. */
export const responseArray = <T,>(value: unknown): T[] => Array.isArray(value) ? value as T[] : value && typeof value === "object" && "data" in value && Array.isArray(value.data) ? value.data as T[] : [];

/** Runs `work` on each item, at most `limit` at a time, keeping the items' order. */
export async function mapLimited<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}