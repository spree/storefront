import { storeApiOptions } from "@/lib/codes";
import { COLLECTIONS_PAGE_SIZE } from "@/lib/data/cached";
import { cachedListCollections } from "@/lib/data/collections";
import { buildCollectionsIndexMarkdown } from "@/lib/markdown/collections";
import {
  markdownErrorResponse,
  markdownNotFound,
  markdownResponse,
  resolveMarkdownMarket,
} from "@/lib/markdown/response";
import { markdownUrl } from "@/lib/markdown/rewrites";
import { collectionsIndexPath } from "@/lib/metadata/collections";
import { PAGE_PARAM, pagedUrl, parsePageParam } from "@/lib/utils/pagination";

interface RouteContext {
  params: Promise<{ country: string; locale: string }>;
}

/**
 * The collections index as Markdown, at `/collections.md` (see
 * `MARKDOWN_REWRITES`), one page at a time (`?page=`) like the page itself.
 */
export async function GET(
  request: Request,
  { params }: RouteContext,
): Promise<Response> {
  const { country, locale } = await params;
  const page = parsePageParam(
    new URL(request.url).searchParams.get(PAGE_PARAM),
  );

  let market;
  let collections;
  try {
    market = await resolveMarkdownMarket(country, locale, []);
    if (!market) return markdownNotFound("page");
    // The same request the page makes, so both use one cache entry.
    collections = await cachedListCollections(
      { page, limit: COLLECTIONS_PAGE_SIZE, sort: "position" },
      storeApiOptions(market),
    );
  } catch (error) {
    return markdownErrorResponse(error, "collections");
  }

  // Each page of the index is its own HTML page, with its own canonical.
  const pageUrl = market.urlFor(collectionsIndexPath(page));
  const markdownIndexUrl = markdownUrl(market.urlFor("/collections"));
  return markdownResponse(
    buildCollectionsIndexMarkdown(collections, {
      pageUrl,
      urlFor: market.urlFor,
      pagination: {
        page,
        pageUrl: (target) => pagedUrl(markdownIndexUrl, target),
      },
    }),
    { canonicalUrl: pageUrl },
  );
}
