import { type NextRequest, NextResponse } from "next/server";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { REQUEST_PATHNAME_HEADER } from "@/i18n/routing";
import { isLocaleCode, toCountryCode } from "@/lib/codes";
import {
  acceptsMarkdown,
  MARKDOWN_PATH_HEADER,
  MARKDOWN_VIA_HEADER,
  type MarkdownVia,
  markdownDestinationFor,
} from "@/lib/markdown/negotiation";
import { MARKDOWN_ROUTE_PREFIX } from "@/lib/markdown/rewrites";
import {
  BUYING_COMPANY_COOKIE,
  getAccessTokenCookieName,
  parseBuyingCompany,
} from "@/lib/spree/cookies";
import { decodeJwtUserId, liveAccessToken } from "@/lib/spree/jwt";
import {
  createSpreeMiddleware,
  isOpenBeforeSignIn,
} from "@/lib/spree/middleware";
import { isMissingStorefrontResource } from "@/lib/spree/missing-resource";
import { isSellerPath, latestSellerPages } from "@/lib/spree/seller-pages";
import { storeRequiresSignIn } from "@/lib/spree/storefront-access";
import { getDefaultCountry, getDefaultLocale } from "@/lib/store";
import { buildAccountLoginHref } from "@/lib/utils/account-redirect";

const spreeMiddleware = createSpreeMiddleware({
  defaultCountry: getDefaultCountry(),
  defaultLocale: getDefaultLocale(),
  supportedLocales: SUPPORTED_LOCALES,
});

/**
 * Matches no route, so Next.js answers with app/global-not-found.tsx and a
 * real 404 status.
 */
const NOT_FOUND_REWRITE_PATH = "/_storefront-not-found";

/** Any page of a market, its home page included. */
const MARKET_PATH = /^(\/[a-z]{2}\/[^/]+)(\/.*)?$/;

const STOREFRONT_PATH = /^\/([^/]+)\/([^/]+)(\/.+)$/;

/**
 * Marks a URL the proxy answered with the 404 page, scoped to that path. The
 * 404 page's cart and session providers call Server Actions and refresh the
 * router on that same URL; without the marker the record's own route answers
 * them with a different page tree and the browser reloads into the 404 page
 * again, in a loop.
 */
const MISSING_PAGE_COOKIE = "spree_missing_page";

/** Who a page is for: a guest has no token, and only a customer a company. */
interface Visitor {
  token?: string;
  company?: string;
}

/**
 * The marker's value: whose 404 it is, and how deep its page is. A product can
 * be missing for a guest but visible to a signed-in customer (their catalogs),
 * so a marker set for one session is not trusted for another, nor for another
 * company the customer buys for.
 *
 * The browser sends a cookie to the pages below its path too: the marker of
 * `/sellers` also arrives with `/sellers/acme`. The same depth means the same
 * page.
 */
function missingPageMarker(
  { token, company }: Visitor,
  pathname: string,
): string {
  const depth = depthSuffix(pathname);
  if (!token) return `guest${depth}`;
  const customer = `customer:${decodeJwtUserId(token) ?? ""}`;
  return `${company ? `${customer}:${company}` : customer}${depth}`;
}

/** How a marker of this page ends, whoever it was set for. */
function depthSuffix(pathname: string): string {
  return `@${pathname.split("/").length - 1}`;
}

/**
 * Every marker the browser sent. It sends one for each missing page at or above
 * this path, all under the same name, and `request.cookies` keeps only the last:
 * that of the page furthest up.
 */
function missingPageMarkers(request: NextRequest): string[] {
  const prefix = `${MISSING_PAGE_COOKIE}=`;
  return (request.headers.get("cookie") ?? "")
    .split(/; */)
    .filter((pair) => pair.startsWith(prefix))
    .map((pair) => {
      try {
        return decodeURIComponent(pair.slice(prefix.length));
      } catch {
        return "";
      }
    });
}

/**
 * Whether a marker was set for this session and page. A customer token without a
 * `user_id` can't be told apart from another customer's, so it never matches
 * and the record is checked again instead.
 */
function markerMatches(
  marker: string,
  visitor: Visitor,
  pathname: string,
): boolean {
  const isUnknown = visitor.token && !decodeJwtUserId(visitor.token);
  return marker === missingPageMarker(visitor, pathname) && !isUnknown;
}

/**
 * Status codes only matter for full page loads. Next.js strips its own router
 * headers before the proxy runs, so in-app navigations, prefetches and Server
 * Actions are told apart by the browser's Sec-Fetch-Dest instead. Crawlers
 * and other clients that don't send it are treated as page loads.
 */
function isPageLoad(request: NextRequest): boolean {
  const destination = request.headers.get("sec-fetch-dest");
  return (
    (request.method === "GET" || request.method === "HEAD") &&
    (!destination || destination === "document")
  );
}

function rewriteToNotFound(request: NextRequest): NextResponse {
  // Forward the original URL so the 404 page renders in the visitor's country
  // and language.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_PATHNAME_HEADER, request.nextUrl.pathname);
  return NextResponse.rewrite(new URL(NOT_FOUND_REWRITE_PATH, request.url), {
    request: { headers: requestHeaders },
  });
}

/**
 * The request headers a Markdown handler reads to log how it was reached.
 * Always set here, so a value the client sent cannot pass through.
 */
function markdownRequestHeaders(
  request: NextRequest,
  via: MarkdownVia,
): Headers {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(MARKDOWN_VIA_HEADER, via);
  requestHeaders.set(MARKDOWN_PATH_HEADER, request.nextUrl.pathname);
  return requestHeaders;
}

/**
 * Markdown for a page URL whose Accept header asks for it: the handler that
 * `MARKDOWN_REWRITES` routes the page's `.md` URL to. Null when the page has
 * no Markdown version or the request wants HTML.
 *
 * The Markdown says `Vary: Accept`; Next.js keeps it and appends its own
 * values. The HTML answer at the same URL cannot say so: the App Router page
 * renderer replaces `Vary` after the proxy and `next.config` headers have
 * run. That HTML is rendered per request (`private, no-store`) and the
 * Markdown is `private` (see `markdownResponse`), so no shared cache stores
 * either at this URL.
 */
function negotiateMarkdown(request: NextRequest): NextResponse | null {
  const destination = markdownDestinationFor(request.nextUrl.pathname);
  if (
    !destination ||
    (request.method !== "GET" && request.method !== "HEAD") ||
    !acceptsMarkdown(request.headers.get("accept"))
  ) {
    return null;
  }
  // Keep the query, such as `?page=2` or `?q=`, which the listings read.
  const target = new URL(destination, request.url);
  target.search = request.nextUrl.search;
  const response = NextResponse.rewrite(target, {
    request: { headers: markdownRequestHeaders(request, "accept") },
  });
  response.headers.set("Vary", "Accept");
  return response;
}

/**
 * A `.md` URL. The router matches the extension of a MARKDOWN_REWRITES
 * source in any case, so `.MD` reaches a Markdown handler too.
 */
const MARKDOWN_URL = /\.md$/i;

/**
 * Sends a guest of a store that requires sign-in to the sign-in page, which
 * brings them back afterwards. Null for a page they may open.
 *
 * Only reads are redirected. A Server Action posts to the page it was called
 * from, and one of them renews an expired session. A customer whose token
 * expired goes to the sign-in page too: it renews the session and sends them
 * on.
 */
function signInRedirect(
  request: NextRequest,
  response: NextResponse,
  token: string | undefined,
): NextResponse | null {
  if (token || (request.method !== "GET" && request.method !== "HEAD")) {
    return null;
  }
  const { pathname, search } = request.nextUrl;
  const match = pathname.match(MARKET_PATH);
  if (!match || isOpenBeforeSignIn(match[2] ?? "")) return null;

  const signIn = NextResponse.redirect(
    new URL(
      buildAccountLoginHref(match[1], `${pathname}${search}`),
      request.url,
    ),
  );
  for (const cookie of response.cookies.getAll()) signIn.cookies.set(cookie);
  return signIn;
}

/**
 * The Markdown pages are read as a guest, so a store that requires sign-in
 * has none.
 */
function markdownRequiresSignIn(): NextResponse {
  return new NextResponse("This store requires sign-in.\n", {
    status: 401,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "private, no-store",
    },
  });
}

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  // A request straight to a Markdown handler did not come through a page or
  // `.md` URL, so it carries no record of one, whatever the client sent.
  // `.md` and negotiated requests reach these handlers by rewrite, which
  // does not run the proxy again.
  if (pathname.startsWith(`${MARKDOWN_ROUTE_PREFIX}/`)) {
    if (await storeRequiresSignIn()) return markdownRequiresSignIn();
    const requestHeaders = new Headers(request.headers);
    requestHeaders.delete(MARKDOWN_VIA_HEADER);
    requestHeaders.delete(MARKDOWN_PATH_HEADER);
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // A `.md` URL continues to its `MARKDOWN_REWRITES` rewrite, which runs
  // after the proxy, and skips country and locale routing: its handler
  // checks both.
  if (MARKDOWN_URL.test(pathname)) {
    if (await storeRequiresSignIn()) return markdownRequiresSignIn();
    return NextResponse.next({
      request: { headers: markdownRequestHeaders(request, "md-url") },
    });
  }

  const response = spreeMiddleware(request);

  // Redirects already decided the response; only a pass-through path is
  // canonical /{country}/{locale}/... at this point.
  if (response.status !== 200) return response;

  // A signed-in customer can see products a guest can't (their catalogs), so
  // the pages and the checks below ask as them.
  const token = liveAccessToken(
    request.cookies.get(getAccessTokenCookieName())?.value,
  );
  const chosen = parseBuyingCompany(
    request.cookies.get(BUYING_COMPANY_COOKIE)?.value,
  );
  const visitor: Visitor = {
    ...(token && { token }),
    ...(token && chosen && !chosen.refused && { company: chosen.id }),
  };
  if (await storeRequiresSignIn()) {
    return (
      signInRedirect(request, response, token) ??
      pageResponse(request, response, visitor, { signInRequired: true })
    );
  }

  return negotiateMarkdown(request) ?? pageResponse(request, response, visitor);
}

/** Country, language and missing-record routing for a storefront page. */
async function pageResponse(
  request: NextRequest,
  response: NextResponse,
  visitor: Visitor,
  { signInRequired = false }: { signInRequired?: boolean } = {},
): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const match = pathname.match(STOREFRONT_PATH);
  if (!match) return response;

  const markers = missingPageMarkers(request);
  const markedMissing = markers.length > 0;
  if (!isPageLoad(request)) {
    if (!markedMissing) {
      // A tab can stay open while the merchant turns the seller pages off. Only
      // visits are answered with the 404: a Server Action belongs to the page
      // on screen.
      return request.method !== "POST" &&
        isSellerPath(match[3] ?? "") &&
        (await latestSellerPages()) === false
        ? rewriteToNotFound(request)
        : response;
    }
    // A Server Action comes from the 404 page itself, so it stays there: another
    // server can still have the setting from before it changed, and answering
    // from the page's own route would reload the browser in a loop.
    if (
      markers.some((marker) => markerMatches(marker, visitor, pathname)) &&
      (request.method === "POST" || !isSellerPath(match[3] ?? ""))
    ) {
      return rewriteToNotFound(request);
    }
    // Check the record again as this session, rather than send the request to
    // a route that may not exist for it. The marker is a page's above this
    // one, or the session changed since the 404 (a sign-in, or an expired
    // token refreshed on the 404 page). Or it is a visit to a seller page:
    // those come back when the merchant turns them on.
  }

  const [, routeCountry, locale, path] = match;
  const country = toCountryCode(routeCountry);
  if (!country || !isLocaleCode(locale)) return response;
  if (
    await isMissingStorefrontResource(path, {
      country,
      locale,
      ...visitor,
      ...(signInRequired ? { signInRequired } : undefined),
    })
  ) {
    const notFound = rewriteToNotFound(request);
    // Keep the country and language cookies the middleware set for this URL,
    // which the 404 page's cart and session actions read.
    for (const cookie of response.cookies.getAll()) {
      notFound.cookies.set(cookie);
    }
    notFound.cookies.set(
      MISSING_PAGE_COOKIE,
      missingPageMarker(visitor, pathname),
      {
        path: pathname,
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60,
      },
    );
    return notFound;
  }

  // The record exists again (or never went missing), so stop routing this
  // URL's actions to the 404 page. Only its own marker can be cleared here: a
  // cookie set for one of a page above would stay behind, and be set again on
  // every Server Action, which Next.js answers by rendering the page again.
  if (markers.some((marker) => marker.endsWith(depthSuffix(pathname)))) {
    response.cookies.set(MISSING_PAGE_COOKIE, "", {
      path: pathname,
      maxAge: 0,
    });
  }
  return response;
}

export const config = {
  matcher: [
    // `/mcp` is the store's MCP server (app/mcp/route.ts), outside country
    // and locale routing.
    "/((?!api/|mcp$|_next/static|_next/image|favicon.ico|.*\\..*$).*)",
    // Every `.md` URL in any case, only to record how the agent reached it.
    // No prefix is left out: MARKDOWN_REWRITES routes `.md` URLs under
    // `/api/` and `/_next/` to the Markdown handlers too, which then 404.
    "/(.*\\.[mM][dD])",
    // Markdown handlers, only to drop a record of the above that a client
    // sent itself. Must match MARKDOWN_ROUTE_PREFIX.
    "/api/markdown/:path*",
  ],
};
