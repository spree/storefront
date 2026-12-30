import type { LocaleCode } from "@spree/sdk";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Inter_Tight } from "next/font/google";
import { Suspense } from "react";
import { ThirdPartyScripts } from "@/components/layout/ThirdPartyScripts";
import { localeDirection } from "@/i18n/locales";
import { AnalyticsScripts } from "@/lib/analytics/scripts";

const spreeApiOrigin = (() => {
  try {
    return process.env.SPREE_API_URL
      ? new URL(process.env.SPREE_API_URL).origin
      : undefined;
  } catch {
    return undefined;
  }
})();

/**
 * Vercel Web Analytics and Speed Insights load scripts from `/_vercel/*`,
 * which only Vercel serves. They are on when Vercel builds or runs the
 * storefront (it sets `VERCEL=1`) and off elsewhere, so a self-hosted
 * storefront makes no requests that 404. `VERCEL_ANALYTICS=true` or `false`
 * overrides that either way.
 */
export function vercelAnalyticsEnabled(): boolean {
  const override = process.env.VERCEL_ANALYTICS?.trim().toLowerCase();
  if (override === "true") return true;
  if (override === "false") return false;
  return process.env.VERCEL === "1";
}

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  display: "swap",
});

interface DocumentShellProps {
  children: React.ReactNode;
  locale: LocaleCode;
}

/** Shared document markup for each root layout. */
export function DocumentShell({ children, locale }: DocumentShellProps) {
  return (
    <html
      lang={locale}
      dir={localeDirection(locale)}
      className={interTight.variable}
      suppressHydrationWarning
    >
      {/* biome-ignore lint/style/noHeadElement: this shell is used only by Next.js root layouts */}
      <head>
        {/* Lets technology profilers recognize the platform. Safe to remove. */}
        <meta name="generator" content="Spree Commerce" />
        {spreeApiOrigin && (
          <>
            <link rel="preconnect" href={spreeApiOrigin} />
            <link rel="dns-prefetch" href={spreeApiOrigin} />
          </>
        )}
        {/* Points agents at the store index (https://llmstxt.org). On every page:
            choosing pages by route here would cost them their static shell. */}
        <link rel="describedby" href="/llms.txt" type="text/plain" />
      </head>
      <ThirdPartyScripts>
        <AnalyticsScripts />
      </ThirdPartyScripts>
      <body className="antialiased min-h-screen flex flex-col">
        <Suspense fallback={null}>{children}</Suspense>
        {vercelAnalyticsEnabled() && (
          <ThirdPartyScripts>
            <Analytics />
            <SpeedInsights />
          </ThirdPartyScripts>
        )}
      </body>
    </html>
  );
}
