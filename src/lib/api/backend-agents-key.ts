import type { Agent as HttpAgent } from "node:http";
import type { Agent as HttpsAgent } from "node:https";

/*
 * Where the server's shared connection pools for the Rezide backend live (made in
 * ./backend-agents.ts at server start). Kept on globalThis so every route bundle uses the same
 * pools. This file has no Node imports (types only), so the API client can read it in any bundle.
 */

export type BackendAgents = { http: HttpAgent; https: HttpsAgent };

const KEY = Symbol.for("rezide.backendAgents.v1");
const store = globalThis as typeof globalThis & { [KEY]?: BackendAgents };

/** The server's connection pools, or undefined (in the browser, in tests, or before server start). */
export const backendAgents = (): BackendAgents | undefined => store[KEY];

export function setBackendAgents(agents: BackendAgents) {
  store[KEY] = agents;
}
