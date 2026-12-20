import { buildProductMarkdown } from "@spree/storefront/markdown";
import { VARIANT_SEARCH_PARAM } from "@spree/storefront/seo";
import { storeApiOptions } from "@/lib/codes";
import {
  MARKETPLACE_PRODUCT_PAGE_EXPAND,
  PRODUCT_PAGE_EXPAND,
} from "@/lib/data/cached";
import { cachedGetProduct } from "@/lib/data/products";
import { markdownLoadFailure } from "@/lib/markdown/load-failure";
import {
  markdownErrorResponse,
  markdownNotFound,
  markdownResponse,
  resolveMarkdownMarket,
} from "@/lib/markdown/response";
import { DEFAULT_SURFACE, isMarketplaceEnabled } from "@/lib/spree";

interface RouteContext {
  params: Promise<{ country: string; locale: string; slug: string }>;
}

/**
 * A product page as Markdown, served at the page's URL plus `.md` (see
 * `MARKDOWN_REWRITES`). It reads the same cached Store API response as the
 * page, at guest prices: an agent's request carries no customer session.
 * A `?variant=` link, kept by both the `.md` rewrite and Accept negotiation,
 * describes that variant as the page preselects it.
 */
export async function GET(
  request: Request,
  { params }: RouteContext,
): Promise<Response> {
  const { country, locale, slug } = await params;

  let market;
  let product;
  try {
    market = await resolveMarkdownMarket(country, locale, [slug]);
    if (!market) return markdownNotFound("product");
    product = await cachedGetProduct(
      slug,
      isMarketplaceEnabled()
        ? MARKETPLACE_PRODUCT_PAGE_EXPAND
        : PRODUCT_PAGE_EXPAND,
      storeApiOptions(market),
      DEFAULT_SURFACE,
      // A guest's token, as the page passes it, so both use one cache entry.
      undefined,
    );
  } catch (error) {
    return market
      ? markdownLoadFailure(error, "product", ["products", slug], market)
      : markdownErrorResponse(error, "product");
  }

  const pageUrl = market.urlFor(`/products/${product.slug}`);
  return markdownResponse(
    buildProductMarkdown(product, {
      pageUrl,
      urlFor: market.urlFor,
      variantId: new URL(request.url).searchParams.get(VARIANT_SEARCH_PARAM),
    }),
    { canonicalUrl: pageUrl },
  );
}
