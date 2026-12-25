import type { Collection, CurrencyCode, LocaleCode, Product } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FeaturedProductsSection } from "@/components/home/FeaturedProductsSection";
import { ProductShelfSection } from "@/components/home/ProductShelfSection";
import { ForgetPageOnLeave } from "@/components/navigation/ForgetPageOnLeave";
import { LazyProductCarousel } from "@/components/products/LazyProductCarousel";
import { countryCodeOf, type RouteCountry } from "@/lib/codes";
import {
  PRODUCT_CARD_FIELDS,
  PRODUCT_CARD_SWATCH_EXPAND,
} from "@/lib/data/cached";
import {
  cachedListCollectionProducts,
  getCollections,
} from "@/lib/data/collections";
import { getLiveAccessToken } from "@/lib/spree";

/** Collections promoted on the home page, in the merchant's order. */
const HOME_COLLECTION_LIMIT = 3;
/** Collections looked at to fill the shelves; leading ones may be empty. */
const HOME_COLLECTION_CANDIDATES = 12;
/** Spare shelves loaded in case a collection has nothing sold in this market. */
const HOME_COLLECTION_SPARES = 2;
/** Two desktop pages of six. */
const PRODUCTS_PER_CAROUSEL = 12;

interface CollectionCarouselsSectionProps {
  basePath: string;
  locale: LocaleCode;
  country: RouteCountry;
  currency?: CurrencyCode;
}

interface CollectionShelf {
  collection: Collection;
  products: Product[];
}

/**
 * The home page's product shelves: one carousel per collection. Falls back to
 * the generic Featured Products carousel when the store has no collection
 * with products to show, or collections fail to load.
 */
export async function CollectionCarouselsSection({
  basePath,
  locale,
  country,
  currency,
}: CollectionCarouselsSectionProps): Promise<React.JSX.Element> {
  const shelves = await loadShelves(locale, country);

  if (!shelves?.length) {
    return (
      <>
        <FeaturedProductsSection
          basePath={basePath}
          locale={locale}
          country={country}
          currency={currency}
        />
        {shelves === null && <ForgetPageOnLeave />}
      </>
    );
  }

  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "home",
  });

  return (
    <>
      {shelves.map(({ collection, products }, index) => (
        <ProductShelfSection
          key={collection.id}
          headingId={`home-collection-${collection.id}`}
          title={collection.name}
          viewAllHref={`${basePath}/collections/${collection.permalink}`}
          viewAllLabel={t("viewAll")}
        >
          <LazyProductCarousel
            products={products}
            basePath={basePath}
            currency={currency}
            listId={`collection-${collection.id}`}
            listName={`Collection: ${collection.name}`}
            prioritizeFirst={index === 0}
          />
        </ProductShelfSection>
      ))}
    </>
  );
}

/**
 * Promoted collections with their first products; empty ones are skipped. Null
 * when they could not be loaded.
 */
async function loadShelves(
  locale: LocaleCode,
  country: RouteCountry,
): Promise<CollectionShelf[] | null> {
  const options = { locale, country: countryCodeOf(country) };
  try {
    const [{ data: collections }, userToken] = await Promise.all([
      getCollections(
        {
          limit: HOME_COLLECTION_CANDIDATES,
          sort: "position",
          fields: ["id", "name", "permalink", "products_count"],
        },
        options,
      ),
      getLiveAccessToken(),
    ]);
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
  } catch (error) {
    unstable_rethrow(error);
    console.error("Home: failed to load collection carousels", error);
    return null;
  }
}
