/**
 * Runs once when a Next.js server starts, before it handles requests.
 * Node only: sets up the shared connection pools for calls to the Rezide backend
 * (src/lib/api/backend-agents.ts, incident review FE-14).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./lib/api/backend-agents");
  }
}
