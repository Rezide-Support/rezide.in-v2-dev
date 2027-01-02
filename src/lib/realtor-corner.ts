/**
 * Broker Corner, the realtors' own app (sign-in, dashboard, plans), lives on its own site. Which one opens depends on
 * where this app runs: localhost, local network and Vercel deployments use the test site; everything else is production.
 * The public realtor pages are in this app, under /realtors (src/features/realtor-site).
 */
export const BROKER_APP_URLS = {
  test: "https://broker.development.rezide.in",
  production: "https://brokers.rezide.in",
} as const;

/** localhost, 127.0.0.1, a phone on the local network (192.168.x.x ...) or a *.vercel.app deployment. */
export function isTestHost(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname) ||
    hostname.endsWith(".vercel.app")
  );
}

export function getBrokerAppUrl(hostname: string) {
  return isTestHost(hostname) ? BROKER_APP_URLS.test : BROKER_APP_URLS.production;
}
