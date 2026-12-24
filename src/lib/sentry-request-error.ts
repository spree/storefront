import * as Sentry from "@sentry/nextjs";

/**
 * Whether the Store API turned the request away for exceeding its rate limit.
 *
 * The limit applies per shopper, so it trips when one client (usually a
 * crawler) sends too many requests. That is the limit working, not a fault
 * in the storefront, and the SDK has already retried after `Retry-After`.
 */
export function isRateLimited(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { status, code } = error as { status?: unknown; code?: unknown };
  return status === 429 || code === "rate_limit_exceeded";
}

type RequestInfo = Parameters<typeof Sentry.captureRequestError>[1];

const REDACTED = "[Filtered]";

function redactQuery(query: string): string {
  const params = new URLSearchParams(query);
  for (const name of [...params.keys()]) {
    if (/token/i.test(name)) params.set(name, REDACTED);
  }
  return params.toString();
}

/**
 * The request as Sentry may keep it, with credentials taken out: a checkout
 * link carries the cart's token in its query, and the routing middleware
 * copies that query into a header, as the browser does in the referrer. Taken
 * out whatever `SENTRY_SEND_DEFAULT_PII` says, since a token is not personal
 * data the merchant can opt into.
 */
export function redactRequest(request: RequestInfo): RequestInfo {
  const [path, query] = request.path.split(/\?(.*)/, 2);
  const headers = Object.fromEntries(
    Object.entries(request.headers).map(([name, value]) => [
      name,
      /token|authorization|request-search|referer/i.test(name)
        ? REDACTED
        : value,
    ]),
  );
  return {
    ...request,
    path: query === undefined ? path : `${path}?${redactQuery(query)}`,
    headers,
  };
}

/**
 * Reports a server error to Sentry unless the Store API refused it for its
 * rate limit.
 */
export function onRequestError(
  ...[error, request, context]: Parameters<typeof Sentry.captureRequestError>
): ReturnType<typeof Sentry.captureRequestError> | undefined {
  if (isRateLimited(error)) return;
  return Sentry.captureRequestError(error, redactRequest(request), context);
}
