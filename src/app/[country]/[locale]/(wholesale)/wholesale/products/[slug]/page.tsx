import type { LocaleCode } from "@spree/sdk";
import { notFound, unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ProductDetails } from "@/app/[country]/[locale]/(storefront)/products/[slug]/ProductDetails";
import { routeParams } from "@/i18n/route-params";
import type { RouteCountry } from "@/lib/codes";
import { PRODUCT_PAGE_EXPAND } from "@/lib/data/cached";
import { getWholesaleProduct } from "@/lib/data/wholesale";
import { initialVariant } from "@/lib/utils/price";
import { WHOLESALE_MIN_QUANTITY } from "@/lib/wholesale";
import { WholesaleGate } from "../../_components/WholesaleGate";

interface WholesaleProductPageProps {
  params: Promise<{ country: string; locale: string; slug: string }>;
  searchParams: Promise<{ variant?: string | string[] }>;
}

/**
 * Wholesale PDP. The gate runs first (so guests see the sign-in wall rather
 * than a 404 from the gated channel); the product fetch happens inside the
 * gate, for an approved buyer. Reuses the storefront <ProductDetails> — its
 * add-to-cart runs through useCart(), which resolves to the wholesale-bound
 * provider inside this route group. Wholesale prices are resolved by the API
 * via the price list on the gated channel.
 */
export default async function WholesaleProductPage({
  params,
  searchParams,
}: WholesaleProductPageProps) {
  const { country, locale, slug } = routeParams(await params);
  const { variant } = await searchParams;
  const requestedVariantId = typeof variant === "string" ? variant : null;

  return (
    <WholesaleGate basePath={`/${country}/${locale}`} allowGuestBrowse>
      {() => (
        <WholesaleProductContent
          country={country}
          locale={locale}
          slug={slug}
          requestedVariantId={requestedVariantId}
        />
      )}
    </WholesaleGate>
  );
}

async function WholesaleProductContent({
  country,
  locale,
  slug,
  requestedVariantId,
}: {
  country: RouteCountry;
  locale: LocaleCode;
  slug: string;
  /** The variant a `?variant=` link names, as on the storefront PDP. */
  requestedVariantId: string | null;
}) {
  const basePath = `/${country}/${locale}/wholesale`;

  let product;
  try {
    product = await getWholesaleProduct(slug, { expand: PRODUCT_PAGE_EXPAND });
  } catch (error) {
    unstable_rethrow(error);
    notFound();
  }

  if (!product) notFound();

  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "wholesale",
  });

  return (
    <>
      <div className="mx-auto w-full max-w-screen-2xl px-4 pt-6 lg:px-8">
        <p className="inline-block border border-border bg-muted px-3 py-2 text-body font-light text-foreground">
          {t("pdp.tradePriceHint", { min: WHOLESALE_MIN_QUANTITY })}
        </p>
      </div>
      <ProductDetails
        // A link to another variant starts afresh, as on the storefront PDP.
        key={requestedVariantId ?? undefined}
        product={product}
        initialVariantId={initialVariant(product, requestedVariantId)?.id}
        basePath={basePath}
        showWishlist={false}
      />
    </>
  );
}
