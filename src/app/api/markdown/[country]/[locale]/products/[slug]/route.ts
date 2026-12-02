import {
  MARKETPLACE_PRODUCT_PAGE_EXPAND,
  PRODUCT_PAGE_EXPAND,
} from "@/lib/data/cached";
import { cachedGetProduct } from "@/lib/data/products";
import { buildProductMarkdown } from "@/lib/markdown/pages";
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
 */
export async function GET(
  _request: Request,
  { params }: RouteContext,
): Promise<Response> {
  const { country, locale, slug } = await params;
  const market = resolveMarkdownMarket(country, locale, [slug]);
  if (!market) return markdownNotFound("product");

  let product;
  try {
    product = await cachedGetProduct(
      slug,
      isMarketplaceEnabled()
        ? MARKETPLACE_PRODUCT_PAGE_EXPAND
        : PRODUCT_PAGE_EXPAND,
      { locale: market.locale, country: market.country },
      DEFAULT_SURFACE,
    );
  } catch (error) {
    return markdownErrorResponse(error, "product");
  }

  const pageUrl = market.urlFor(`/products/${product.slug}`);
  return markdownResponse(
    buildProductMarkdown(product, { pageUrl, urlFor: market.urlFor }),
    { canonicalUrl: pageUrl },
  );
}
