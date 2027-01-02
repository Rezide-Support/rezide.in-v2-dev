import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/** Origin of the spatial-search API from env (e.g. http://localhost:3001); allowed in dev CSP only. */
const spatialOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SPATIAL_API_URL ?? "").origin;
  } catch {
    return "";
  }
})();

/**
 * Content-Security-Policy. Allows exactly the origins the app loads:
 * images from Unsplash, the Rezide CDN/backend, Google Maps and OpenStreetMap tiles; API
 * calls to the Rezide backend and the spatial-search service; everything else
 * from this origin. Google Maps (landmark map, directions iframe and place icons) as
 * rezide.in uses it. The realtor pages (/realtors) add Zanoo's chat widget and the
 * Learning Center film on Rezide's S3 bucket. `'unsafe-inline'` is kept for scripts/styles because the
 * App Router injects inline hydration scripts and Tailwind/Leaflet inject inline
 * styles; a nonce-based policy is a future hardening. Dev adds `'unsafe-eval'`
 * and websockets for Turbopack HMR.
 */
const csp = [
  `default-src 'self'`,
  `base-uri 'self'`,
  `object-src 'none'`,
  `frame-ancestors 'none'`,
  `form-action 'self'`,
  `img-src 'self' data: blob: https://images.unsplash.com https://cdn.rezide.in https://api.rezide.in https://tile.openstreetmap.org https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com https://cdnjs.cloudflare.com${isDev ? " https://*.devtunnels.ms http://localhost:*" : ""}`,
  `font-src 'self' data: https://fonts.gstatic.com`,
  `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
  `script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://maps.gstatic.com https://widget.zanoo.in${isDev ? " 'unsafe-eval'" : ""}`,
  // TEMPORARY (dev only): `https://*.devtunnels.ms` lets local testing use a backend dev tunnel. Remove after testing.
  `connect-src 'self' https://api.rezide.in https://si.rezide.in https://*.googleapis.com https://*.gstatic.com https://*.google.com${isDev ? ` ws: wss: https://*.devtunnels.ms${spatialOrigin ? ` ${spatialOrigin}` : ""}` : ""}`,
  `worker-src 'self' blob:`,
  `media-src 'self' https://cdn.rezide.in https://api.rezide.in https://rezide.s3.ap-south-1.amazonaws.com`,
  // Preserve developer-hosted HTTPS tours as well as Google Maps and video embeds.
  `frame-src https:`,
  ...(isDev ? [] : [`upgrade-insecure-requests`]),
].join("; ");

/** Security headers applied to every response (security audit A-9). */
const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

/** Agent ids from before firm pages existed (`/realtors/<firm>-<agent>`). */
const LEGACY_AGENT_IDS = [
  ["assetpro", "rukmani-iyer"],
  ["vora", "dipesh-vora"],
  ["skyline", "arjun-mehta"],
  ["urbannest", "sana-qureshi"],
  ["keystone", "vikram-rao"],
  ["networth", "neha-kapoor"],
  ["landmark", "karan-malhotra"],
  ["crest", "priya-nair"],
] as const;

/**
 * Crawlers that read only the HTML as sent, so they get the title and description in <head> instead of streamed in later.
 * First Next.js's own list (next/dist/shared/lib/router/utils/html-bots.js), which this setting replaces; then AI assistants.
 */
const HTML_LIMITED_BOTS =
  /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-User|Claude-SearchBot|PerplexityBot|Perplexity-User|meta-externalagent|Amazonbot|CCBot|DuckAssistBot|MistralAI-User/i;

const nextConfig: NextConfig = {
  htmlLimitedBots: HTML_LIMITED_BOTS,
  allowedDevOrigins: ["192.168.1.29"],
  cacheComponents: true,
  partialPrefetching: true,
  // Don't advertise the framework (security audit A-9).
  poweredByHeader: false,
  // Security headers on every route (security audit A-9).
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The category banners' ready-made sizes (PERF-57): browsers keep them 4 hours, as they did from the image optimizer.
      { source: "/images/property/:banner(\\w+-hero-\\d+\\.webp)", headers: [{ key: "Cache-Control", value: "public, max-age=14400, must-revalidate" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Only for an environment that still sets NEXT_PUBLIC_API_BASE_URL=/v1/admin. The default calls the backend directly.
  async rewrites() {
    return [{ source: "/v1/admin/:path*", destination: "https://api.rezide.in/v1/admin/:path*" }];
  },
  // Canonical URLs for the discovery tabs (see src/lib/home-routes.ts).
  async redirects() {
    return [
      // The listings page used to live at /search; query strings carry over.
      { source: "/search", destination: "/properties", permanent: true },
      // Realtor Corner is now the realtor site at /realtors.
      { source: "/realtor-corner", destination: "/realtors", permanent: true },
      // Agent pages moved from /realtors/<firm>-<agent> to /brokers/<firm>/<agent> (v1's firm → agent hierarchy).
      ...LEGACY_AGENT_IDS.map(([firm, agent]) => ({
        source: `/realtors/${firm}-${agent}`,
        destination: `/brokers/${firm}/${agent}`,
        permanent: true,
      })),
      // The dashboard opens on Contacts. Redirecting here (not in a page) avoids rendering an empty segment.
      { source: "/dashboard", destination: "/dashboard/contacts", permanent: false },
      { source: "/homes", destination: "/", permanent: true },
      { source: "/project/:id", destination: "/projects/:id", permanent: true },
      { source: "/listing/:id", destination: "/properties/:id", permanent: true },
      { source: "/homes/lease", destination: "/homes/rent", permanent: true },
      { source: "/:category(offices|retail|industrial|land)/rent", destination: "/:category/lease", permanent: true },
    ];
  },
  images: {
    // Sample photography is served from Unsplash. Replace or extend this list
    // when listing media moves to the production CDN.
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "api.rezide.in", pathname: "/v1/admin/file/upload/**" },
      // Listing and project photos from the Rezide backend.
      { protocol: "https", hostname: "cdn.rezide.in", pathname: "/images/**" },
      // TEMPORARY (dev only): uploads served through a backend dev tunnel. Remove after testing.
      ...(isDev ? [{ protocol: "https" as const, hostname: "*.devtunnels.ms", pathname: "/v1/admin/file/upload/**" }] : []),
      // Dev only: uploads from a backend run locally (API_SERVER_BASE_URL=http://localhost:4000/v1/admin).
      ...(isDev ? [{ protocol: "http" as const, hostname: "localhost", pathname: "/v1/admin/file/upload/**" }] : []),
    ],
    qualities: [70, 75],
    // Some networks (NAT64) resolve cdn.rezide.in to an address Next treats as private, and every photo answers 400.
    // Local development only: production keeps this SSRF protection.
    dangerouslyAllowLocalIP: process.env.NODE_ENV === "development",
  },
};

export default nextConfig;
