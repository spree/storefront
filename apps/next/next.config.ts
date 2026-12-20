import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import type { RemotePattern } from "next/dist/shared/lib/image-config";
import createNextIntlPlugin from "next-intl/plugin";
import { MARKDOWN_REWRITES } from "./src/lib/markdown/rewrites";

const withNextIntl = createNextIntlPlugin();

/**
 * The directory Turbopack resolves modules from and output tracing starts at:
 * the nearest one up from this app that holds a pnpm-workspace.yaml. In the
 * storefront repository that is the workspace root, so the @spree/storefront*
 * packages linked from packages/ resolve and are traced into the standalone
 * build. In a project generated from this app it is the project itself, which
 * carries its own pnpm-workspace.yaml. Either way the search stops there, so a
 * checkout nested inside another workspace (the Spree monorepo clones the
 * storefront into `storefront/`) never resolves modules from the parent.
 */
function workspaceRoot(): string {
  let dir = __dirname;
  while (!existsSync(join(dir, "pnpm-workspace.yaml"))) {
    const parent = dirname(dir);
    if (parent === dir) return __dirname;
    dir = parent;
  }
  return dir;
}

const root = workspaceRoot();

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
  outputFileTracingRoot: root,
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
  // The @spree/storefront* packages export their TypeScript source inside
  // the workspace and built JavaScript once published; Next.js compiles them
  // either way, so an edit in packages/ reloads like an edit in the app.
  transpilePackages: [
    "@spree/sdk",
    "@spree/storefront",
    "@spree/storefront-emails",
    "@spree/storefront-wholesale",
    "@spree/storefront-payments",
    "@spree/storefront-payments-stripe",
    "@spree/storefront-payments-adyen",
    "@spree/storefront-payments-paypal",
    "@spree/storefront-integrations",
    "@spree/storefront-integrations-gtm",
    "@spree/storefront-integrations-klaviyo",
  ],
  reactCompiler: true,
  experimental: {
    // Real 404 responses for missing products, categories and policies render
    // app/global-not-found.tsx (see src/proxy.ts).
    globalNotFound: true,
    // Order documents go through a Server Action: up to 4 MB, plus the form
    // around the file. Vercel refuses a request body over 4.5 MB.
    serverActions: { bodySizeLimit: "4.5mb" },
    optimizePackageImports: [
      "lucide-react",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-dialog",
    ],
  },
  turbopack: {
    root,
  },
  async rewrites() {
    return { beforeFiles: MARKDOWN_REWRITES, afterFiles: [], fallback: [] };
  },
  cacheComponents: true,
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
