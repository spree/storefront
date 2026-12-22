import * as Sentry from "@sentry/nextjs";
import { guardAgainstBrowserTranslation } from "@/lib/browser-translation-guard";
import {
  PII_DATA_COLLECTION,
  PRIVATE_DATA_COLLECTION,
} from "@/lib/sentry-data-collection";

// Runs before React hydrates, so the first commit after Google Translate
// rewrites the page already goes through the guard.
guardAgainstBrowserTranslation();

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

// Opt-in to sending PII (IP addresses, cookies, user data) to Sentry.
// Defaults to false for privacy. Set NEXT_PUBLIC_SENTRY_SEND_DEFAULT_PII=true to enable.
const sendDefaultPii =
  process.env.NEXT_PUBLIC_SENTRY_SEND_DEFAULT_PII === "true";

if (dsn) {
  Sentry.init({
    dsn,
    dataCollection: sendDefaultPii
      ? PII_DATA_COLLECTION
      : PRIVATE_DATA_COLLECTION,
    tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,
    ignoreErrors: [
      // Microsoft's Safe Links scanner opens links from Outlook emails (order
      // confirmations, password resets) in a headless browser that rejects a
      // promise of its own. It is no shopper, and nothing on the page threw.
      /^Non-Error promise rejection captured with value: Object Not Found Matching Id:\d+, MethodName:\w+, ParamCount:\d+$/,
    ],
    // Scripts the browser itself injects into the page, not the storefront's
    // code: Safari's `web-inspector://` (Web Inspector, and the page scans
    // some iOS apps run through it). An error they throw is wrapped by the SDK
    // like one of ours, so it is filtered by where it was thrown.
    denyUrls: [/^web-inspector:\/\//],
  });
}

export const onRouterTransitionStart = dsn
  ? Sentry.captureRouterTransitionStart
  : undefined;
