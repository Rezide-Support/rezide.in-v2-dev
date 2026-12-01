import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { personProfileRoute, resetPersonCache } = await import("./realtor-proxy");
const { resetUpstreamCache } = await import("./rezide-upstream");

const ID = "64b263414a6652391296cb74";
const ask = (id = ID) => personProfileRoute(new Request(`http://localhost/api/brokers/person?lookupId=${id}`));
const broker = { data: { agent: { _id: "agent-1", fname: "Asha", lname: "Rao" }, general_information: { firm_name: "Rao Realty" } } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("realtor person lookups (incident review FE-8)", () => {
  let fetch: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetPersonCache();
    resetUpstreamCache();
    fetch = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => fetch.mockRestore());

  it("reuses a realtor's profile for later cards and visitors", async () => {
    fetch.mockImplementation(async () => json(broker));
    expect(await (await ask()).json()).toMatchObject({ name: "Asha Rao", firmName: "Rao Realty" });
    expect(await (await ask()).json()).toMatchObject({ name: "Asha Rao" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("shares one backend call between lookups that arrive together", async () => {
    fetch.mockImplementation(async () => json(broker));
    const responses = await Promise.all([ask(), ask(), ask()]);
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("doesn't keep a backend failure: the next lookup tries again", async () => {
    fetch.mockImplementationOnce(async () => json({ message: "down" }, 500)).mockImplementation(async () => json(broker));
    expect((await ask()).status).toBe(502);
    await new Promise((r) => setTimeout(r, 0));
    expect((await ask()).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("remembers an unknown realtor briefly", async () => {
    fetch.mockImplementation(async () => json({ data: {} }));
    expect((await ask()).status).toBe(404);
    await new Promise((r) => setTimeout(r, 0));
    expect((await ask()).status).toBe(404);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
