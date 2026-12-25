import type { CurrencyCode, LocaleCode } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FeaturedProductsSection } from "@/components/home/FeaturedProductsSection";
import { ProductShelfSection } from "@/components/home/ProductShelfSection";
import { LazyProductCarousel } from "@/components/products/LazyProductCarousel";
import type { RouteCountry } from "@/lib/codes";
import { type CollectionShelf, loadCollectionShelves } from "@/lib/data/home";
import { getLiveAccessToken } from "@/lib/spree";

interface CollectionCarouselsSectionProps {
  basePath: string;
  locale: LocaleCode;
  country: RouteCountry;
  currency?: CurrencyCode;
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

  if (shelves.length === 0) {
    return (
      <FeaturedProductsSection
        basePath={basePath}
        locale={locale}
        country={country}
        currency={currency}
      />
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

/** The shelves, or none when they could not be loaded. */
async function loadShelves(
  locale: LocaleCode,
  country: RouteCountry,
): Promise<CollectionShelf[]> {
  try {
    const userToken = await getLiveAccessToken();
    return await loadCollectionShelves({ country, locale }, userToken);
  } catch (error) {
    unstable_rethrow(error);
    console.error("Home: failed to load collection carousels", error);
    return [];
  }
}
