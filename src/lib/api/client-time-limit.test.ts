// @vitest-environment node
// Server code: runs in Node, against a real (local, slow) HTTP server and a real connection pool.
import { Agent, createServer, type Server } from "node:http";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setBackendAgents, type BackendAgents } from "./backend-agents-key";
import { api, ApiError } from "./client";

/** Answers after `?ms=` milliseconds (default 1,500). */
let server: Server;
let base = "";
beforeAll(async () => {
  server = createServer((req, res) => {
    const ms = Number(new URL(req.url ?? "/", "http://x").searchParams.get("ms") ?? 1500);
    setTimeout(() => res.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}'), ms);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

/** A pool of one connection, as when all of the server's MAX_SOCKETS are busy. */
let agent: Agent;
const usePool = () => {
  agent = new Agent({ keepAlive: true, maxSockets: 1 });
  setBackendAgents({ http: agent, https: agent } as unknown as BackendAgents);
};
afterEach(() => {
  agent?.destroy();
  setBackendAgents(undefined as unknown as BackendAgents);
});

const timed = async (call: Promise<unknown>) => {
  const start = Date.now();
  const outcome = await call.then((r) => ({ ok: true as const, value: r }), (e: unknown) => ({ ok: false as const, error: e }));
  return { ...outcome, ms: Date.now() - start };
};

describe("a backend call's time limit counts the wait for a connection (performance audit PERF-43)", () => {
  it("stops a call waiting for a busy connection at its own limit, reported as a timeout", async () => {
    usePool();
    const holder = api.get(`${base}/slow?ms=1500`, { timeout: 5000 });
    await new Promise((r) => setTimeout(r, 50));
    const waiting = await timed(api.get(`${base}/slow?ms=10`, { timeout: 300 }));
    expect(waiting.ok).toBe(false);
    // Before PERF-43 it waited for the whole 1.5 s the connection was busy, then its own 300 ms.
    expect(waiting.ms).toBeLessThan(1000);
    expect(waiting.ms).toBeGreaterThanOrEqual(250);
    expect(!waiting.ok && waiting.error).toBeInstanceOf(ApiError);
    expect(!waiting.ok && (waiting.error as ApiError).code).toBe("timeout");
    expect((await holder).data).toEqual({ ok: true });
  });

  it("frees the connection: a call after the stopped one is answered", async () => {
    usePool();
    const holder = api.get(`${base}/slow?ms=800`, { timeout: 5000 });
    await new Promise((r) => setTimeout(r, 50));
    await timed(api.get(`${base}/slow?ms=10`, { timeout: 200 }));
    await holder;
    const next = await timed(api.get(`${base}/fast?ms=10`, { timeout: 2000 }));
    expect(next.ok && (next.value as { data: unknown }).data).toEqual({ ok: true });
  });

  it("times out a slow answer as before, when a connection is free", async () => {
    usePool();
    const slow = await timed(api.get(`${base}/slow?ms=1500`, { timeout: 300 }));
    expect(!slow.ok && (slow.error as ApiError).code).toBe("timeout");
    expect(slow.ms).toBeLessThan(1000);
  });

  it("answers a call within its limit as before", async () => {
    usePool();
    expect((await api.get(`${base}/fast?ms=10`, { timeout: 2000 })).data).toEqual({ ok: true });
  });

  it("still lets the caller's own signal cancel the call", async () => {
    usePool();
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 100);
    const cancelled = await timed(api.get(`${base}/slow?ms=1500`, { timeout: 5000, signal: controller.signal }));
    expect(cancelled.ok).toBe(false);
    expect(cancelled.ms).toBeLessThan(1000);
    // Not a timeout: it was cancelled.
    expect(!cancelled.ok && (cancelled.error as ApiError).code).not.toBe("timeout");
  });
});
