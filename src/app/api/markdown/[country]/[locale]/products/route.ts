import { storeApiOptions } from "@/lib/codes";
import { LISTING_PAGE_SIZE, PRODUCT_CARD_FIELDS } from "@/lib/data/cached";
import { cachedListProducts } from "@/lib/data/products";
import {
  buildProductListingMarkdown,
  type ProductListing,
} from "@/lib/markdown/products-listing";
import {
  markdownErrorResponse,
  markdownNotFound,
  markdownResponse,
  resolveMarkdownMarket,
} from "@/lib/markdown/response";
import { markdownUrl } from "@/lib/markdown/rewrites";
import { DEFAULT_SURFACE } from "@/lib/spree";
import {
  LISTING_PARAM_KEYS,
  parseListingSearchParams,
} from "@/lib/utils/listing-search-params";
import { PAGE_PARAM, pagedUrl, parsePageParam } from "@/lib/utils/pagination";
import { buildProductQueryParams } from "@/lib/utils/product-query";
import { MAX_SEARCH_QUERY_LENGTH } from "@/lib/utils/quick-search";

interface RouteContext {
  params: Promise<{ country: string; locale: string }>;
}

/**
 * The product listing as Markdown, at `/products.md` (see
 * `MARKDOWN_REWRITES`): every product, or a search with the terms in the
 * page's own `q` parameter, one page at a time (`?page=`) at guest prices.
 * Sorting and filters are not supported.
 */
export async function GET(
  request: Request,
  { params }: RouteContext,
): Promise<Response> {
  const { country, locale } = await params;
  const searchParams = new URL(request.url).searchParams;
  const page = parsePageParam(searchParams.get(PAGE_PARAM));
  // Read as the page reads it: trimmed, and blank means no search.
  const { query } = parseListingSearchParams(searchParams);
  const tooLong = (query?.length ?? 0) > MAX_SEARCH_QUERY_LENGTH;

  let market;
  let listing: ProductListing;
  try {
    market = await resolveMarkdownMarket(country, locale, []);
    if (!market) return markdownNotFound("page");
    if (tooLong) {
      listing = { kind: "too-long" };
    } else {
      // The request the page makes for this search with no filters or sort,
      // so page 1 shares its cache entry.
      const products = await cachedListProducts(
        {
          limit: LISTING_PAGE_SIZE,
          ...buildProductQueryParams({ optionValues: [] }, query),
          fields: PRODUCT_CARD_FIELDS,
          page,
        },
        storeApiOptions(market),
        DEFAULT_SURFACE,
        // A guest's token, as the page passes it.
        undefined,
      );
      listing = query
        ? { kind: "search", query, products }
        : { kind: "all", products };
    }
  } catch (error) {
    return markdownErrorResponse(error, "product listing");
  }

  // The page's canonical leaves out the search, as its metadata does.
  const canonicalUrl = market.urlFor("/products");
  // Input too long to be search terms is not echoed back.
  const search = { [LISTING_PARAM_KEYS.query]: tooLong ? undefined : query };
  return markdownResponse(
    buildProductListingMarkdown(listing, {
      pageUrl: pagedUrl(canonicalUrl, 1, search),
      urlFor: market.urlFor,
      pagination: {
        page,
        pageUrl: (target) =>
          pagedUrl(markdownUrl(canonicalUrl), target, search),
      },
    }),
    { canonicalUrl },
  );
}
