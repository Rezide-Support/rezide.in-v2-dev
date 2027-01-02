import { InfiniteQueryObserver, QueryClient, QueryObserver, type QueryKey } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultProjectCriteria, defaultPropertyCriteria } from "@/features/search/criteria";
import { api } from "@/lib/api/client";
import { projectQueries, propertyQueries } from "./queries";

/** The requests sent, each answered only when the test says so. */
type Sent = { url: string; signal?: AbortSignal; answer: (data: unknown) => void };
let sent: Sent[];
let client: QueryClient;

const homes = (bhk: number) => defaultPropertyCriteria({ city: "Mumbai", intent: "buy", category: "homes", bhk: [String(bhk)] });
const projects = (q: string) => defaultProjectCriteria({ city: "Mumbai", q });
const page = (id: string) => ({ items: [{ id }], total: 1, page: 1, perPage: 9, pageCount: 1 });

describe("requests replaced by a newer one (performance audit PERF-60)", () => {
  beforeEach(() => {
    sent = [];
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.spyOn(api, "get").mockImplementation((url, config) =>
      new Promise((resolve, reject) => {
        const signal = config?.signal as AbortSignal | undefined;
        sent.push({ url, signal, answer: (data) => resolve({ data }) });
        signal?.addEventListener("abort", () => reject(new Error("canceled")));
      }),
    );
  });
  afterEach(() => {
    client.clear();
    vi.restoreAllMocks();
  });

  it.each([
    ["property search", "/api/properties", propertyQueries.search(homes(2)), propertyQueries.search(homes(3))],
    ["property count", "/api/properties/count", propertyQueries.count(homes(2)), propertyQueries.count(homes(3))],
    ["project search", "/api/projects", projectQueries.search(projects("Lodha")), projectQueries.search(projects("Oberoi"))],
  ] as [string, string, { queryKey: QueryKey }, { queryKey: QueryKey }][])("cancels the old %s and keeps the new one", async (_, url, first, second) => {
    const observer = new QueryObserver(client, first);
    const stop = observer.subscribe(() => {});
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    observer.setOptions(second);
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent.map((request) => request.url)).toEqual([url, url]);
    expect(sent.map((request) => request.signal?.aborted)).toEqual([true, false]);
    sent[1].answer({ ...page("new"), total: 7 });
    await vi.waitFor(() => expect(observer.getCurrentResult()).toMatchObject({ isSuccess: true, isFetching: false, isPlaceholderData: false }));
    // The cancelled search isn't an error: going back to it searches again.
    expect(client.getQueryState(first.queryKey)).toMatchObject({ status: "pending", fetchStatus: "idle", error: null });
    observer.setOptions(first);
    await vi.waitFor(() => expect(sent).toHaveLength(3));
    sent[2].answer({ ...page("old"), total: 5 });
    await vi.waitFor(() => expect(observer.getCurrentResult()).toMatchObject({ isSuccess: true, isPlaceholderData: false }));
    stop();
  });

  it("cancels the map list of an area the map has left", async () => {
    const observer = new InfiniteQueryObserver(client, propertyQueries.mapList(homes(2), [72.8, 19, 72.9, 19.1]));
    const stop = observer.subscribe(() => {});
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    observer.setOptions(propertyQueries.mapList(homes(2), [72.9, 19, 73, 19.1]));
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(sent.map((request) => request.signal?.aborted)).toEqual([true, false]);
    stop();
  });

  it("keeps a request that another part of the page still needs", async () => {
    const options = propertyQueries.search(homes(2));
    const [one, two] = [new QueryObserver(client, options), new QueryObserver(client, options)];
    const stops = [one.subscribe(() => {}), two.subscribe(() => {})];
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    stops[0]();
    expect(sent[0].signal?.aborted).toBe(false);
    stops[1]();
    expect(sent[0].signal?.aborted).toBe(true);
  });
});
