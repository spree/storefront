import { storeApiOptions } from "@/lib/codes";
import {
  CATEGORY_PAGE_EXPAND,
  LISTING_PAGE_SIZE,
  PRODUCT_CARD_FIELDS,
} from "@/lib/data/cached";
import {
  cachedGetCategory,
  cachedListCategoryProducts,
} from "@/lib/data/categories";
import { markdownLoadFailure } from "@/lib/markdown/load-failure";
import { buildCategoryMarkdown } from "@/lib/markdown/pages";
import {
  markdownErrorResponse,
  markdownNotFound,
  markdownResponse,
  resolveMarkdownMarket,
} from "@/lib/markdown/response";
import { markdownUrl } from "@/lib/markdown/rewrites";
import { PAGE_PARAM, pagedUrl, parsePageParam } from "@/lib/utils/pagination";

interface RouteContext {
  params: Promise<{ country: string; locale: string; permalink: string[] }>;
}

/**
 * A category page as Markdown, served at the page's URL plus `.md` (see
 * `MARKDOWN_REWRITES`), with one page of its products at guest prices:
 * the first, or the one `?page=` names.
 */
export async function GET(
  request: Request,
  { params }: RouteContext,
): Promise<Response> {
  const { country, locale, permalink } = await params;
  const page = parsePageParam(
    new URL(request.url).searchParams.get(PAGE_PARAM),
  );

  let market;
  let category;
  let products;
  try {
    market = await resolveMarkdownMarket(country, locale, permalink);
    if (!market) return markdownNotFound("category");
    const options = storeApiOptions(market);
    category = await cachedGetCategory(
      permalink.join("/"),
      { expand: CATEGORY_PAGE_EXPAND },
      options,
    );
    // The same request the page makes for an unfiltered page, so page 1
    // shares the page's cache entry and later pages those of its infinite
    // scroll.
    products = await cachedListCategoryProducts(
      category.id,
      {
        limit: LISTING_PAGE_SIZE,
        in_category: category.id,
        fields: PRODUCT_CARD_FIELDS,
        page,
      },
      options,
      // A guest's token, as the page passes it, so both use one cache entry.
      undefined,
    );
  } catch (error) {
    return market
      ? markdownLoadFailure(error, "category", ["c", ...permalink], market)
      : markdownErrorResponse(error, "category");
  }

  const pageUrl = market.urlFor(`/c/${category.permalink}`);
  return markdownResponse(
    buildCategoryMarkdown(category, products, {
      pageUrl,
      urlFor: market.urlFor,
      pagination: {
        page,
        pageUrl: (target) => pagedUrl(markdownUrl(pageUrl), target),
      },
    }),
    { canonicalUrl: pageUrl },
  );
}
