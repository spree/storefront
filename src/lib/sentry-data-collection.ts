import type { init } from "@sentry/nextjs";

type DataCollection = NonNullable<Parameters<typeof init>[0]["dataCollection"]>;

/**
 * Name snippets for headers and query params that can carry a client's IP
 * address or identity (`x-forwarded-for`, `x-real-ip`, `cf-connecting-ip`,
 * `via`, `remote-user`, ...). Matched as case-insensitive substrings. Same list
 * Sentry v10 applied when `sendDefaultPii` was false.
 */
const PII_KEY_SNIPPETS = ["forwarded", "-ip", "remote-", "via", "-user"];

/**
 * Names that carry a credential: a cart token in a checkout link's query
 * (`?token=`), the Spree token headers, and the copy of the query the routing
 * middleware passes on (`x-spree-request-search`).
 */
export const CREDENTIAL_KEY_SNIPPETS = ["token", "request-search"];

/**
 * Request headers that can carry a credential: the referrer repeats the whole
 * address of the page before, such as a password reset link and its token.
 */
const CREDENTIAL_REQUEST_SNIPPETS = [...CREDENTIAL_KEY_SNIPPETS, "referer"];

/**
 * Response headers that can repeat a request's query, and so a cart token: the
 * middleware's copy of it, and the target of a country or language redirect.
 */
const CREDENTIAL_RESPONSE_SNIPPETS = [...CREDENTIAL_KEY_SNIPPETS, "location"];

/**
 * Sentry v11 replaced `sendDefaultPii` with `dataCollection`, and its defaults
 * collect user info (IP addresses), cookies, IP-carrying headers and query
 * params, request bodies and stack-frame local variables. This keeps the
 * storefront's previous privacy-first default (`sendDefaultPii: false`) unless
 * PII collection is explicitly opted into.
 *
 * It mirrors v10's `sendDefaultPii: false` mapping, but is stricter on cookies
 * and stack-frame local variables, which are dropped entirely. Note that
 * `userInfo: false` alone doesn't keep client IPs out: v11 still copies raw
 * request headers onto HTTP server spans, hence the header denylist.
 */
export const PRIVATE_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: {
    request: { deny: [...PII_KEY_SNIPPETS, ...CREDENTIAL_REQUEST_SNIPPETS] },
    response: { deny: [...PII_KEY_SNIPPETS, ...CREDENTIAL_RESPONSE_SNIPPETS] },
  },
  httpBodies: [],
  urlQueryParams: { deny: [...PII_KEY_SNIPPETS, ...CREDENTIAL_KEY_SNIPPETS] },
  genAI: { inputs: false, outputs: false },
  databaseQueryData: false,
  stackFrameVariables: false,
} satisfies DataCollection;

/**
 * What `SENTRY_SEND_DEFAULT_PII=true` collects: Sentry's defaults, which
 * include personal data, but never a credential. Sentry filters names such
 * as `token` itself only by default, so the denylists keep the middleware's
 * copy of the query (`x-spree-request-search`) out too. Bodies and local
 * variables have no names to filter by, and Server Actions carry passwords
 * and cart tokens in theirs, so neither is collected.
 */
export const PII_DATA_COLLECTION = {
  cookies: { deny: CREDENTIAL_KEY_SNIPPETS },
  httpHeaders: {
    request: { deny: CREDENTIAL_REQUEST_SNIPPETS },
    response: { deny: CREDENTIAL_RESPONSE_SNIPPETS },
  },
  httpBodies: [],
  urlQueryParams: { deny: CREDENTIAL_KEY_SNIPPETS },
  stackFrameVariables: false,
} satisfies DataCollection;
