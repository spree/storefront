import { LISTING_PAGE_SIZE, PRODUCT_CARD_FIELDS } from "@/lib/data/cached";
import {
  cachedGetCollection,
  cachedListCollectionProducts,
} from "@/lib/data/collections";
import { buildCollectionMarkdown } from "@/lib/markdown/collections";
import {
  markdownErrorResponse,
  markdownNotFound,
  markdownResponse,
  resolveMarkdownMarket,
} from "@/lib/markdown/response";
import { markdownUrl } from "@/lib/markdown/rewrites";
import { PAGE_PARAM, pagedUrl, parsePageParam } from "@/lib/utils/pagination";

interface RouteContext {
  params: Promise<{ country: string; locale: string; permalink: string }>;
}

/**
 * A collection page as Markdown, served at the page's URL plus `.md` (see
 * `MARKDOWN_REWRITES`), with one page of its products at guest prices: the
 * first, or the one `?page=` names.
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
  let collection;
  let products;
  try {
    market = await resolveMarkdownMarket(country, locale, [permalink]);
    if (!market) return markdownNotFound("collection");
    collection = await cachedGetCollection(permalink, {
      country: market.country,
      locale: market.locale,
    });
    if (!collection) return markdownNotFound("collection");
    // The same request the page makes for an unfiltered page, so page 1
    // shares the page's cache entry.
    products = await cachedListCollectionProducts(
      collection.id,
      { limit: LISTING_PAGE_SIZE, fields: PRODUCT_CARD_FIELDS, page },
      { locale: market.locale, country: market.country },
      // A guest's token, as the page passes it.
      undefined,
    );
  } catch (error) {
    return markdownErrorResponse(error, "collection");
  }

  const pageUrl = market.urlFor(`/collections/${collection.permalink}`);
  return markdownResponse(
    buildCollectionMarkdown(collection, products, {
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
