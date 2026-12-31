import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  LISTING_SECTION_CLASS_NAME,
  ListingCount,
  ProductListing,
} from "@/components/products/ProductListing";
import { SellerHeader } from "@/components/sellers/SellerHeader";
import { routeParams } from "@/i18n/route-params";
import { storeApiOptions } from "@/lib/codes";
import { resolveCurrency } from "@/lib/data/markets";
import { getProductFilters } from "@/lib/data/products";
import { requireSellerPages, showsSellers } from "@/lib/data/seller-pages";
import { getSeller, getSellerProducts } from "@/lib/data/sellers";
import { buildHreflangLanguages } from "@/lib/metadata/alternates";
import { buildCanonicalUrl } from "@/lib/seo";
import { getStoreUrl } from "@/lib/store";
import { parseListingSearchParams } from "@/lib/utils/listing-search-params";

/** Same expand list for page and metadata so both share one cache entry. */
const SELLER_PAGE_EXPAND = ["policies"];

interface SellerPageProps {
  params: Promise<{ country: string; locale: string; slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: SellerPageProps): Promise<Metadata> {
  const { country, locale, slug } = routeParams(await params);
  if (!(await showsSellers(locale))) return {};
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "sellers",
  });

  const seller = await getSeller(
    slug,
    { expand: SELLER_PAGE_EXPAND },
    storeApiOptions({ country, locale }),
  );
  if (!seller) return { title: t("sellerNotFound") };

  const title = seller.name;
  const description =
    seller.about?.slice(0, 160) || t("metaDescription", { name: seller.name });
  const image = seller.cover_photo_url || seller.logo_url;
  const path = `/sellers/${seller.slug}`;
  const storeUrl = getStoreUrl();
  const canonicalUrl = storeUrl
    ? buildCanonicalUrl(storeUrl, `/${country}/${locale}${path}`)
    : undefined;
  const languages = storeUrl
    ? await buildHreflangLanguages({ storeUrl, country, locale, path })
    : undefined;

  return {
    title,
    description,
    ...(canonicalUrl
      ? {
          alternates: {
            canonical: canonicalUrl,
            ...(languages ? { languages } : {}),
          },
        }
      : {}),
    openGraph: {
      title,
      description,
      ...(canonicalUrl ? { url: canonicalUrl } : {}),
      type: "website",
      ...(image ? { images: [{ url: image, alt: seller.name }] } : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function SellerPage({
  params,
  searchParams,
}: SellerPageProps): Promise<React.JSX.Element> {
  const { country, locale, slug } = routeParams(await params);
  // The layout gates this too, but layout and page render in parallel.
  await requireSellerPages(locale);
  const [rawSearchParams, seller, currency, t] = await Promise.all([
    searchParams,
    getSeller(
      slug,
      { expand: SELLER_PAGE_EXPAND },
      storeApiOptions({ country, locale }),
    ),
    resolveCurrency(country),
    getTranslations({ locale: locale as Locale, namespace: "sellers" }),
  ]);

  // The 404 status comes from the proxy's existence check; this is the
  // fallback for a seller that disappears between that check and the render.
  if (!seller) notFound();

  const basePath = `/${country}/${locale}`;
  const listingState = parseListingSearchParams(rawSearchParams);

  // Pre-bind the seller ID so the client InfiniteProductList island gets a
  // single-arg fetcher; `.bind()` on a server action serializes across the
  // server→client boundary where an inline closure would not.
  const fetchSellerProducts = getSellerProducts.bind(null, seller.id);

  const baseParams = { seller_id_eq: seller.id };

  return (
    <section className={LISTING_SECTION_CLASS_NAME}>
      <SellerHeader
        seller={seller}
        basePath={basePath}
        locale={locale as Locale}
        count={
          <ListingCount
            state={listingState}
            baseParams={baseParams}
            fetchProducts={fetchSellerProducts}
            locale={locale as Locale}
            compact={Boolean(seller.square_logo_url || seller.logo_url)}
          />
        }
      />

      <ProductListing
        state={listingState}
        basePath={basePath}
        currency={currency}
        locale={locale as Locale}
        listId={`seller-${seller.id}`}
        listName={`Seller: ${seller.name}`}
        baseParams={baseParams}
        fetchProducts={fetchSellerProducts}
        fetchFilters={getProductFilters}
        emptyMessage={t("noProducts")}
        storeUrl={getStoreUrl()}
      />
    </section>
  );
}
