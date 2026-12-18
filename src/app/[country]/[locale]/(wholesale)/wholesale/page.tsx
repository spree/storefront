import { getTranslations } from "next-intl/server";
import {
  LISTING_SECTION_CLASS_NAME,
  ListingHeader,
  ProductListing,
} from "@/components/products/ProductListing";
import { routeParams } from "@/i18n/route-params";
import { resolveCurrency } from "@/lib/data/markets";
import {
  getWholesaleProductFilters,
  getWholesaleProducts,
} from "@/lib/data/wholesale";
import { parseListingSearchParams } from "@/lib/utils/listing-search-params";
import { WHOLESALE_MIN_QUANTITY } from "@/lib/wholesale";
import { WholesaleGate } from "./_components/WholesaleGate";

interface WholesalePlpProps {
  params: Promise<{ country: string; locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function WholesaleProductsPage({
  params,
  searchParams,
}: WholesalePlpProps) {
  const { country, locale } = routeParams(await params);
  const rawSearchParams = await searchParams;
  const basePath = `/${country}/${locale}/wholesale`;
  const currency = await resolveCurrency(country);

  const listingState = parseListingSearchParams(rawSearchParams);
  const query = listingState.query;

  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "wholesale",
  });

  return (
    <WholesaleGate basePath={`/${country}/${locale}`} allowGuestBrowse>
      {() => (
        <section className={`${LISTING_SECTION_CLASS_NAME} pt-2 md:pt-6`}>
          <ListingHeader
            title={t("plp.title")}
            description={
              <>
                <p>{t("plp.subtitle")}</p>
                <p className="mt-4 inline-block border border-border bg-muted px-3 py-2 text-body font-light text-foreground">
                  {t("plp.tradePriceNote", { min: WHOLESALE_MIN_QUANTITY })}
                </p>
              </>
            }
          />

          <ProductListing
            state={listingState}
            basePath={basePath}
            currency={currency}
            locale={locale as Locale}
            listId="wholesale-catalog"
            listName="Wholesale Catalog"
            fetchProducts={getWholesaleProducts}
            fetchFilters={getWholesaleProductFilters}
            showWishlist={false}
            emptyMessage={
              query ? t("plp.noMatchingProducts", { query }) : t("plp.empty")
            }
          />
        </section>
      )}
    </WholesaleGate>
  );
}
