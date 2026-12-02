import type { init } from "@sentry/nextjs";

type DataCollection = NonNullable<Parameters<typeof init>[0]["dataCollection"]>;

/**
 * Sentry v11 replaced `sendDefaultPii` with `dataCollection`, and its defaults
 * collect user info (IP addresses), cookies, request bodies and stack-frame
 * local variables. This keeps the storefront's previous privacy-first default
 * (`sendDefaultPii: false`) unless PII collection is explicitly opted into.
 *
 * `userInfo: false` alone doesn't keep client IPs out: v11 still copies raw
 * request headers onto HTTP server spans, including proxy headers such as
 * `x-forwarded-for` / `x-vercel-forwarded-for`. The header denylist (substring
 * match) covers every header the SDK reads a client IP from.
 */
export const PRIVATE_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: {
    request: { deny: ["forwarded", "client-ip", "real-ip", "connecting-ip"] },
    response: true,
  },
  httpBodies: [],
  stackFrameVariables: false,
} satisfies DataCollection;
