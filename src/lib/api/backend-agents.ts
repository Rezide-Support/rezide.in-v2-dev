import "server-only";
import { Agent as HttpAgent } from "node:http";
import { Agent as HttpsAgent } from "node:https";
import { setBackendAgents } from "./backend-agents-key";

/*
 * Server only, loaded once at server start (src/instrumentation.ts). Connection pools for the
 * API client's calls to the Rezide backend (incident review FE-14):
 * - keep-alive: connections are reused instead of opening a new one per call;
 * - at most MAX_SOCKETS open connections per backend host in this process: extra calls wait
 *   briefly for a free connection instead of opening hundreds at once.
 */

const MAX_SOCKETS = 64;
/** Idle connections kept open for reuse. */
const MAX_FREE_SOCKETS = 16;

const options = { keepAlive: true, maxSockets: MAX_SOCKETS, maxFreeSockets: MAX_FREE_SOCKETS };

setBackendAgents({ http: new HttpAgent(options), https: new HttpsAgent(options) });
