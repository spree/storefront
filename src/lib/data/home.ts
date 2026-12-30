import type { Category, Collection, LocaleCode, Product } from "@spree/sdk";
import { type RouteCountry, storeApiOptions } from "@/lib/codes";
import {
  PRODUCT_CARD_FIELDS,
  PRODUCT_CARD_SWATCH_EXPAND,
} from "@/lib/data/cached";
import { getCategories } from "@/lib/data/categories";
import {
  cachedListCollectionProducts,
  getCollections,
} from "@/lib/data/collections";
import { cachedListProducts } from "@/lib/data/products";

// What the home page shows, shared by the page's sections and its Markdown
// version so both hold the same content and use the same cache entries. Each
// function throws when the Store API fails; the caller decides what to show.

/** Collections promoted on the home page, in the merchant's order. */
const HOME_COLLECTION_LIMIT = 3;
/** Collections looked at to fill the shelves; leading ones may be empty. */
const HOME_COLLECTION_CANDIDATES = 12;
/** Spare shelves loaded in case a collection has nothing sold in this market. */
const HOME_COLLECTION_SPARES = 2;
/** Two desktop pages of six. */
const PRODUCTS_PER_CAROUSEL = 12;
/** Category cards on the home page. */
const FEATURED_CATEGORY_LIMIT = 6;
/** Categories looked at to find ones with an image. */
const FEATURED_CATEGORY_CANDIDATES = 48;

interface HomeMarket {
  country: RouteCountry;
  locale: LocaleCode;
}

export interface CollectionShelf {
  collection: Collection;
  products: Product[];
}

/**
 * Promoted collections with their first products; empty ones are skipped.
 * `userToken` narrows and prices the products for a signed-in customer.
 */
export async function loadCollectionShelves(
  market: HomeMarket,
  userToken?: string,
): Promise<CollectionShelf[]> {
  const options = storeApiOptions(market);
  const { data: collections } = await getCollections(
    {
      limit: HOME_COLLECTION_CANDIDATES,
      sort: "position",
      fields: ["id", "name", "permalink", "products_count"],
    },
    options,
  );
  const shelves = await Promise.all(
    collections
      .filter((collection) => collection.products_count > 0)
      .slice(0, HOME_COLLECTION_LIMIT + HOME_COLLECTION_SPARES)
      .map(async (collection) => {
        const { data: products } = await cachedListCollectionProducts(
          collection.id,
          {
            limit: PRODUCTS_PER_CAROUSEL,
            fields: PRODUCT_CARD_FIELDS,
            expand: PRODUCT_CARD_SWATCH_EXPAND,
          },
          options,
          userToken,
        );
        return { collection, products };
      }),
  );
  // A collection can count products that aren't sold in this market.
  return shelves
    .filter((shelf) => shelf.products.length > 0)
    .slice(0, HOME_COLLECTION_LIMIT);
}

/** The products shown when no collection has any to show. */
export async function loadFeaturedProducts(
  market: HomeMarket,
  userToken?: string,
): Promise<Product[]> {
  const { data } = await cachedListProducts(
    {
      limit: PRODUCTS_PER_CAROUSEL,
      fields: PRODUCT_CARD_FIELDS,
      expand: PRODUCT_CARD_SWATCH_EXPAND,
    },
    storeApiOptions(market),
    "dtc",
    userToken,
  );
  return data ?? [];
}

export function categoryImageUrl(category: Category): string | null {
  return category.image_url ?? category.square_image_url;
}

/**
 * The categories the home page features, in the store's order with those
 * that have an image first.
 */
export async function loadFeaturedCategories(
  market: HomeMarket,
): Promise<Category[]> {
  const { data } = await getCategories(
    { limit: FEATURED_CATEGORY_CANDIDATES },
    storeApiOptions(market),
  );
  const withImages = data.filter(categoryImageUrl);
  const withoutImages = data.filter((category) => !categoryImageUrl(category));
  return [...withImages, ...withoutImages].slice(0, FEATURED_CATEGORY_LIMIT);
}
