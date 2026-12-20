import type { LocaleCode } from "@spree/sdk";
import { SpreeError } from "@spree/sdk";
import { type RouteCountry, storeApiOptions } from "@/lib/codes";
import {
  markdownErrorResponse,
  markdownNotFound,
} from "@/lib/markdown/response";
import { isMissingStorefrontResource } from "@/lib/spree/missing-resource";

/**
 * The response when a cached Store API call for a page's record failed.
 *
 * An error thrown inside `"use cache"` reaches the caller rebuilt as a plain
 * `Error`, without the `SpreeError` class or its `status`, so a missing
 * record cannot be told from an outage by the error alone. In that case
 * this asks the Store API again, uncached, through the same check the proxy
 * uses for HTML pages: only a real 404 answers 404, anything else 503.
 *
 * `segments` are the storefront path after `/{country}/{locale}`, with each
 * segment as the route received it, such as `["c", "men", "t-shirts"]`.
 */
export async function markdownLoadFailure(
  error: unknown,
  what: string,
  segments: string[],
  market: { country: RouteCountry; locale: LocaleCode },
): Promise<Response> {
  if (!(error instanceof SpreeError)) {
    // The lookup decodes each segment, so encode them as they came in a URL.
    const path = `/${segments.map(encodeURIComponent).join("/")}`;
    // `fresh`: a cached "found" answer is already contradicted by this
    // failure, and reusing it would answer a deleted record with a 503.
    const missing = await isMissingStorefrontResource(
      path,
      storeApiOptions(market),
      { fresh: true },
    ).catch(() => false);
    if (missing) return markdownNotFound(what);
  }
  return markdownErrorResponse(error, what);
}
