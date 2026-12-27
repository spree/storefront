import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import type { RemotePattern } from "next/dist/shared/lib/image-config";
import createNextIntlPlugin from "next-intl/plugin";
import { MARKDOWN_REWRITES } from "./src/lib/markdown/rewrites";

const withNextIntl = createNextIntlPlugin();

/**
 * Allow product/asset images served by the configured Spree backend. Spree
 * returns Active Storage URLs on its own host (which may differ from
 * SPREE_API_URL's — e.g. store URL vs API URL, http vs https, with or without a
 * port), so we allow the SPREE_API_URL hostname over both protocols and any
 * port rather than hardcoding specific hosts. Set SPREE_IMAGES_URL when images
 * are served from a different host than the API — e.g. spree.sh puts images
 * behind a CDN (console.spree.sh) — and it takes precedence over SPREE_API_URL.
 * The pathname stays scoped to Active Storage. Falls back to `localhost` when
 * neither variable is set (dev).
 */
function spreeImagePatterns(): RemotePattern[] {
  const raw = (
    process.env.SPREE_IMAGES_URL || process.env.SPREE_API_URL
  )?.trim();
  let hostname = "localhost";
  if (raw) {
    try {
      hostname = new URL(raw).hostname;
    } catch {
      // Malformed URL — keep the localhost fallback.
    }
  }
  const pathname = "/rails/active_storage/**";
  return [
    { protocol: "http", hostname, pathname },
    { protocol: "https", hostname, pathname },
  ];
}

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: [
    "shop.lvh.me",
    "*.trycloudflare.com",
    "192.168.33.13",
    // Spree monorepo worktrees: store.<branch>.spree.localhost
    "**.spree.localhost",
  ],
  env: {
    NEXT_PUBLIC_SENTRY_DSN: process.env.SENTRY_DSN || "",
  },
  transpilePackages: ["@spree/sdk"],
  reactCompiler: true,
  experimental: {
    // Real 404 responses for missing products, categories and policies render
    // app/global-not-found.tsx (see src/proxy.ts).
    globalNotFound: true,
    // Order documents go through a Server Action: up to 4 MB, plus the form
    // around the file. Vercel refuses a request body over 4.5 MB.
    serverActions: { bodySizeLimit: "4.5mb" },
    // Lets `instant()` from @next/playwright pause navigations in a production
    // build. Only for test builds: never set it on a public deployment.
    exposeTestingApiInProductionBuild: process.env.EXPOSE_TESTING_API === "1",
  },
  turbopack: {
    root: __dirname,
  },
  async rewrites() {
    return { beforeFiles: MARKDOWN_REWRITES, afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      {
        source: "/:path*",
        // Other sites can't show the store in a frame and trick a shopper into
        // clicking it. Not a Content-Security-Policy here: file downloads set
        // their own (`sandbox`), and the two would compete for one header.
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
      },
    ];
  },
  cacheComponents: true,
  // Links prefetch one App Shell per route instead of every visible URL. A
  // link that should load its own content before the click asks for it with
  // `prefetch={true}`, or on hover, focus or touch with <IntentLink>.
  partialPrefetching: true,
  // `stale` is also how long the browser reuses a page it has shown. That
  // covers a page rendered from cached data alone. Where a page also depends on
  // the shopper (a signed-in customer's catalog and prices), Next.js keeps
  // nothing unless the page exports `unstable_dynamicStaleTime`, so the catalog
  // pages export the same 300 seconds. A Server Action that calls updateTag or
  // changes a cookie clears the browser's copies, AuthProvider clears them when
  // another tab signs in or out, and <ForgetPageOnLeave> drops a page that
  // failed to load.
  cacheLife: {
    tenMinutes: {
      stale: 300, // 5 minutes client stale window
      revalidate: 600, // 10 minutes until background revalidation
      expire: 3600, // 1 hour max before recompute on idle entries
    },
    // Products and collections. Webhooks expire them as soon as they change
    // (src/lib/webhooks), so an idle entry can safely be served stale while
    // a fresh copy renders in the background, instead of making the next
    // visit wait for the Store API. Low-traffic pages are idle for hours, so
    // with a one-hour expire most of their visits waited. Data without a
    // webhook (categories, policies, sellers, sitemaps) stays on tenMinutes.
    catalog: {
      stale: 300, // 5 minutes client stale window
      revalidate: 600, // 10 minutes until background revalidation
      expire: 86400, // 1 day
    },
  },
  images: {
    qualities: [25, 50, 75, 85, 100],
    dangerouslyAllowLocalIP: true, // Allow localhost images in development
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    remotePatterns: [
      // Derived from SPREE_IMAGES_URL (if set) or SPREE_API_URL.
      ...spreeImagePatterns(),
      // Hosted demo / tunnel backends whose image host differs from SPREE_API_URL.
    ],
  },
};

const configWithIntl = withNextIntl(nextConfig);

export default process.env.SENTRY_DSN
  ? withSentryConfig(configWithIntl, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      silent: !process.env.CI,

      // Upload a larger set of source maps for prettier stack traces (increases build time)
      widenClientFileUpload: true,

      // Automatically delete source maps after uploading to Sentry
      // so they are not served publicly
      sourcemaps: {
        deleteSourcemapsAfterUpload: true,
      },

      // Disables the Sentry SDK build-time telemetry
      telemetry: false,
    })
  : configWithIntl;
