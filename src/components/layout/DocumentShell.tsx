import { GoogleTagManager } from "@next/third-parties/google";
import type { LocaleCode } from "@spree/sdk";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Inter_Tight } from "next/font/google";
import Script from "next/script";
import { Suspense } from "react";
import { ThirdPartyScripts } from "@/components/layout/ThirdPartyScripts";
import { localeDirection } from "@/i18n/locales";

const gtmId = process.env.GTM_ID;
const spreeApiOrigin = (() => {
  try {
    return process.env.SPREE_API_URL
      ? new URL(process.env.SPREE_API_URL).origin
      : undefined;
  } catch {
    return undefined;
  }
})();

// Klaviyo's loader: queues calls made before klaviyo.js arrives.
const KLAVIYO_STUB =
  '!function(){if(!window.klaviyo){window._klOnsite=window._klOnsite||[];try{window.klaviyo=new Proxy({},{get:function(n,i){return"push"===i?function(){var n;(n=window._klOnsite).push.apply(n,arguments)}:function(){for(var n=arguments.length,o=new Array(n),w=0;w<n;w++)o[w]=arguments[w];var t="function"==typeof o[o.length-1]?o.pop():void 0,e=new Promise((function(n){window._klOnsite.push([i].concat(o,[function(i){t&&t(i),n(i)}]))}));return e}}})}catch(n){window.klaviyo=window.klaviyo||[],window.klaviyo.push=function(){var n;(n=window._klOnsite).push.apply(n,arguments)}}}}();';

/** Klaviyo's onsite script, when KLAVIYO_COMPANY_ID (the public key) is set. */
export function KlaviyoScript() {
  const companyId = process.env.KLAVIYO_COMPANY_ID?.trim();
  if (!companyId) return null;
  const id = encodeURIComponent(companyId);

  return (
    <>
      <Script id="klaviyo-init" strategy="afterInteractive">
        {KLAVIYO_STUB}
      </Script>
      <Script
        id="klaviyo-onsite"
        strategy="afterInteractive"
        src={`https://static.klaviyo.com/onsite/js/${id}/klaviyo.js?company_id=${id}`}
      />
    </>
  );
}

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
        {gtmId && <GoogleTagManager gtmId={gtmId} />}
        <KlaviyoScript />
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
