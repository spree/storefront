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
import { buildCategoryMarkdown } from "@/lib/markdown/pages";
import {
  markdownErrorResponse,
  markdownNotFound,
  markdownResponse,
  resolveMarkdownMarket,
} from "@/lib/markdown/response";

interface RouteContext {
  params: Promise<{ country: string; locale: string; permalink: string[] }>;
}

/**
 * A category page as Markdown, served at the page's URL plus `.md` (see
 * `MARKDOWN_REWRITES`), with the first page of its products at guest prices.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext,
): Promise<Response> {
  const { country, locale, permalink } = await params;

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
    // The same request the page makes for its first, unfiltered page.
    products = await cachedListCategoryProducts(
      category.id,
      {
        limit: LISTING_PAGE_SIZE,
        in_category: category.id,
        fields: PRODUCT_CARD_FIELDS,
        page: 1,
      },
      options,
      // A guest's token, as the page passes it, so both use one cache entry.
      undefined,
    );
  } catch (error) {
    return markdownErrorResponse(error, "category");
  }

  const pageUrl = market.urlFor(`/c/${category.permalink}`);
  return markdownResponse(
    buildCategoryMarkdown(category, products, {
      pageUrl,
      urlFor: market.urlFor,
    }),
    { canonicalUrl: pageUrl },
  );
}
