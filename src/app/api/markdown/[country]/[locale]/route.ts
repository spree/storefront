import { storeApiOptions } from "@/lib/codes";
import { getHeroCollection } from "@/lib/data/collections";
import {
  loadCollectionShelves,
  loadFeaturedCategories,
  loadFeaturedProducts,
} from "@/lib/data/home";
import { getStore } from "@/lib/data/store";
import { buildHomeMarkdown } from "@/lib/markdown/home";
import {
  markdownErrorResponse,
  markdownNotFound,
  markdownResponse,
  resolveMarkdownMarket,
} from "@/lib/markdown/response";

interface RouteContext {
  params: Promise<{ country: string; locale: string }>;
}

/**
 * The home page as Markdown, at `/{country}/{locale}.md` (see
 * `MARKDOWN_REWRITES`), with the products a guest sees at guest prices.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext,
): Promise<Response> {
  const { country, locale } = await params;

  let market;
  let data;
  try {
    market = await resolveMarkdownMarket(country, locale, []);
    if (!market) return markdownNotFound("page");
    const [store, hero, shelves, categories] = await Promise.all([
      getStore(market.locale),
      getHeroCollection(storeApiOptions(market)),
      loadCollectionShelves(market),
      loadFeaturedCategories(market),
    ]);
    // No id means getStore fell back to a placeholder name, which must not be
    // published or cached.
    if (!store.id) throw new Error("The store could not be loaded.");
    data = {
      store,
      hero,
      shelves,
      categories,
      featuredProducts:
        shelves.length === 0 ? await loadFeaturedProducts(market) : [],
    };
  } catch (error) {
    // Not a 404 even when the Store API answers one: that is a collection
    // deleted since the cached list, and the home page itself still exists.
    return markdownErrorResponse(
      new Error("Loading the home page content failed.", { cause: error }),
      "home page",
    );
  }

  const pageUrl = market.urlFor("");
  return markdownResponse(
    buildHomeMarkdown(data, { pageUrl, urlFor: market.urlFor }),
    { canonicalUrl: pageUrl },
  );
}
