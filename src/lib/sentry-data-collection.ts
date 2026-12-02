import type { init } from "@sentry/nextjs";

type DataCollection = NonNullable<Parameters<typeof init>[0]["dataCollection"]>;

/**
 * Sentry v11 replaced `sendDefaultPii` with `dataCollection`, and its defaults
 * collect user info (IP addresses), cookies, request bodies and stack-frame
 * local variables. This keeps the storefront's previous privacy-first default
 * (`sendDefaultPii: false`) unless PII collection is explicitly opted into.
 */
export const PRIVATE_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpBodies: [],
  stackFrameVariables: false,
} satisfies DataCollection;
