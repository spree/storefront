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

/**
 * Reports a server error to Sentry unless the Store API refused it for its
 * rate limit.
 */
export function onRequestError(
  ...args: Parameters<typeof Sentry.captureRequestError>
): ReturnType<typeof Sentry.captureRequestError> | undefined {
  if (isRateLimited(args[0])) return;
  return Sentry.captureRequestError(...args);
}
