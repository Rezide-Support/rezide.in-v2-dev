import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { GET } from "@/app/api/projects/[id]/transaction-summary/route";

/* Shared answers live for the whole test file: each test uses its own project id. */
let next = 0;
const projectId = () => `66f3ca67d7f5683ae57720${(next++).toString(16).padStart(2, "0")}`;
const ask = (id: string, kind = "sale") =>
  GET(new Request(`http://localhost/api/projects/${id}/transaction-summary?kind=${kind}`), {
    params: Promise.resolve({ id }),
  } as Parameters<typeof GET>[1]);

describe("a project's transaction summary for guests (performance audit PERF-16)", () => {
  let backend: MockAdapter;
  beforeEach(() => {
    backend = new MockAdapter(api);
  });
  afterEach(() => {
    backend.restore();
    vi.useRealTimers();
  });
  const calls = () => backend.history.post.filter((r) => r.url === "/transaction/filter");

  it("asks the backend once and shares the answer with every guest", async () => {
    const id = projectId();
    backend.onPost("/transaction/filter").reply(200, { result_count: 3, data: [{}] });
    for (let i = 0; i < 5; i++) expect(await (await ask(id)).json()).toEqual({ hasTransactions: true });
    expect(calls()).toHaveLength(1);
    expect(JSON.parse(calls()[0].data)).toEqual({ projectIds: [id], transaction_type: "Sale" });
  });

  it("keeps sale and rent answers apart", async () => {
    const id = projectId();
    backend.onPost("/transaction/filter").reply((config) => [200, JSON.parse(config.data).transaction_type === "Rental" ? { result_count: 0, data: [] } : { result_count: 1 }]);
    expect(await (await ask(id, "sale")).json()).toEqual({ hasTransactions: true });
    expect(await (await ask(id, "rent")).json()).toEqual({ hasTransactions: false });
    expect(calls()).toHaveLength(2);
  });

  it("doesn't keep a failure: the next guest asks again", async () => {
    const id = projectId();
    backend.onPost("/transaction/filter").replyOnce(500).onPost("/transaction/filter").reply(200, { result_count: 1 });
    expect((await ask(id)).status).toBe(502);
    expect(await (await ask(id)).json()).toEqual({ hasTransactions: true });
    expect(calls()).toHaveLength(2);
  });

  it("asks again after 10 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const id = projectId();
    backend.onPost("/transaction/filter").reply(200, { result_count: 1 });
    await ask(id);
    vi.advanceTimersByTime(9 * 60_000);
    await ask(id);
    expect(calls()).toHaveLength(1);
    vi.advanceTimersByTime(2 * 60_000);
    await ask(id);
    expect(calls()).toHaveLength(2);
  });

  it("still rejects an invalid request without asking the backend", async () => {
    expect((await ask("nope")).status).toBe(400);
    expect((await ask(projectId(), "lease")).status).toBe(400);
    expect(calls()).toHaveLength(0);
  });
});
