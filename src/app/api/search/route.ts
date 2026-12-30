import { NextResponse } from "next/server";
import { resolveSupportedLocale } from "@/i18n/locales";
import { toCountryCode } from "@/lib/codes";
import { quickSearch } from "@/lib/data/search";
import { isCatalogClosedToVisitor } from "@/lib/data/storefront-access";
import { getLiveAccessToken } from "@/lib/spree";
import {
  EMPTY_QUICK_SEARCH_RESULTS,
  MAX_SEARCH_QUERY_LENGTH,
  QUICK_SEARCH_MAX_AGE,
  type QuickSearchResults,
} from "@/lib/utils/quick-search";

/**
 * Header search-as-you-type. A GET Route Handler rather than a Server Action,
 * so keystrokes run in parallel instead of queueing and repeated queries are
 * cached by the browser.
 * Country and locale come from the query string (the proxy does not run on
 * `/api`), so each market's results get their own cache entries.
 *
 * Signed-in customers get results narrowed to their catalogs and priced for
 * them, so their responses are never stored. Guest responses are cached
 * privately and vary on the cookie, so signing in or switching accounts in the
 * same browser never serves an earlier session's results.
 */
export async function GET(
  request: Request,
): Promise<NextResponse<QuickSearchResults | { error: string }>> {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q") ?? "";
  const country = toCountryCode(searchParams.get("country"));
  const locale = resolveSupportedLocale(searchParams.get("locale") ?? "");

  if (!country || !locale) {
    return NextResponse.json(
      { error: "country and locale are required" },
      { status: 400 },
    );
  }

  if (query.length > MAX_SEARCH_QUERY_LENGTH) {
    return NextResponse.json(EMPTY_QUICK_SEARCH_RESULTS);
  }

  // The proxy does not run here to send a guest to the sign-in page.
  if (await isCatalogClosedToVisitor()) {
    return NextResponse.json(EMPTY_QUICK_SEARCH_RESULTS, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const [results, customerToken] = await Promise.all([
    quickSearch(query, { country, locale }),
    getLiveAccessToken(),
  ]);

  return NextResponse.json(results, {
    headers: {
      "Cache-Control": customerToken
        ? "private, no-store"
        : `private, max-age=${QUICK_SEARCH_MAX_AGE}`,
      Vary: "Cookie",
    },
  });
}
