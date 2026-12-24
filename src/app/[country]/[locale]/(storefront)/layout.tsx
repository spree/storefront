import type { Category, Collection, LocaleCode, Seller } from "@spree/sdk";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import {
  Footer,
  FooterCategoryLinks,
  FooterPolicyLinks,
} from "@/components/layout/Footer";
import {
  Header,
  HeaderDesktopNavigation,
  HeaderMobileMenu,
  HeaderSearchCategories,
} from "@/components/layout/Header";
import { MainContent, SkipLink } from "@/components/layout/SkipLink";
import { routeParams } from "@/i18n/route-params";
import { type RouteCountry, storeApiOptions } from "@/lib/codes";
import { getCategories } from "@/lib/data/categories";
import { getCollections } from "@/lib/data/collections";
import { getPolicyLinks } from "@/lib/data/policy-links";
import { getSellers } from "@/lib/data/sellers";
import { isMarketplaceEnabled } from "@/lib/spree";
import { withTimeout } from "@/lib/utils/with-timeout";

interface StorefrontLayoutProps {
  children: React.ReactNode;
  params: Promise<{ country: string; locale: string }>;
}

interface StorefrontNavigationProps {
  basePath: string;
  country: RouteCountry;
  locale: LocaleCode;
}

const EMPTY_CATEGORIES: Category[] = [];
const EMPTY_COLLECTIONS: Collection[] = [];
const EMPTY_SELLERS: Seller[] = [];

/** Collections listed in the menu; the rest are one "View all" away. */
const NAV_COLLECTION_LIMIT = 24;
/** Collections or sellers listed in a desktop menu panel. */
const NAV_PANEL_LIMIT = 8;
/** How long the mobile menu waits for collections before rendering without. */
const NAV_COLLECTION_DEADLINE_MS = 2000;

function MobileNavigationFallback() {
  return (
    <div
      aria-hidden="true"
      className="size-6 bg-muted animate-pulse motion-reduce:animate-none"
    />
  );
}

function FooterCategoryLinksFallback() {
  return (
    <li aria-hidden="true">
      <span className="block h-4 w-24 rounded bg-muted animate-pulse motion-reduce:animate-none" />
    </li>
  );
}

/**
 * Navigation categories are optional chrome, so defer their first load until
 * there is a real request instead of making every prerendered page contact the
 * Store API. Primitive arguments let React deduplicate category navigation
 * consumers within the request; successful responses keep using the persistent
 * cache in getCategories.
 */
const getRootCategories = cache(
  async (country: RouteCountry, locale: LocaleCode) => {
    await connection();

    return getCategories(
      {
        depth_eq: 0,
        expand: ["children.children"],
      },
      storeApiOptions({ country, locale }),
    )
      .then((res) => res.data)
      .catch((error) => {
        unstable_rethrow(error);
        console.error("StorefrontLayout: failed to load categories", error);
        return EMPTY_CATEGORIES;
      });
  },
);

/**
 * Collections for the menu, in the merchant's order. Optional chrome like the
 * categories: a failure, or a response slower than the deadline, leaves a
 * plain "Collections" link rather than holding up the menu.
 */
const getNavCollections = cache(
  async (country: RouteCountry, locale: LocaleCode) => {
    await connection();

    const collections = getCollections(
      {
        limit: NAV_COLLECTION_LIMIT,
        sort: "position",
        fields: ["id", "name", "permalink", "image_url", "square_image_url"],
      },
      storeApiOptions({ country, locale }),
    )
      .then((res) => res.data)
      .catch((error) => {
        unstable_rethrow(error);
        console.error("StorefrontLayout: failed to load collections", error);
        return EMPTY_COLLECTIONS;
      });

    return withTimeout(
      collections,
      NAV_COLLECTION_DEADLINE_MS,
      EMPTY_COLLECTIONS,
    );
  },
);

/** Sellers for the menu, under the same terms as the collections. */
const getNavSellers = cache(
  async (country: RouteCountry, locale: LocaleCode) => {
    if (!isMarketplaceEnabled()) return EMPTY_SELLERS;
    await connection();

    const sellers = getSellers(
      { limit: NAV_PANEL_LIMIT },
      storeApiOptions({ country, locale }),
    )
      .then((res) => res.data)
      .catch((error) => {
        unstable_rethrow(error);
        console.error("StorefrontLayout: failed to load sellers", error);
        return EMPTY_SELLERS;
      });

    return withTimeout(sellers, NAV_COLLECTION_DEADLINE_MS, EMPTY_SELLERS);
  },
);

function CategoryLinks({
  categories,
  basePath,
}: {
  categories: Category[];
  basePath: string;
}) {
  return (
    <ul>
      {categories.map((category) => (
        <li key={category.id}>
          <Link href={`${basePath}/c/${category.permalink}`}>
            {category.name}
          </Link>
          {category.children && category.children.length > 0 && (
            <CategoryLinks categories={category.children} basePath={basePath} />
          )}
        </li>
      ))}
    </ul>
  );
}

async function StorefrontMobileNavigation({
  basePath,
  country,
  locale,
}: StorefrontNavigationProps) {
  const [rootCategories, collections] = await Promise.all([
    getRootCategories(country, locale),
    getNavCollections(country, locale),
  ]);

  return (
    <HeaderMobileMenu
      rootCategories={rootCategories}
      collections={collections}
      basePath={basePath}
    />
  );
}

async function StorefrontDesktopNavigation({
  basePath,
  country,
  locale,
}: StorefrontNavigationProps) {
  const [rootCategories, collections, sellers] = await Promise.all([
    getRootCategories(country, locale),
    getNavCollections(country, locale),
    getNavSellers(country, locale),
  ]);

  return (
    <HeaderDesktopNavigation
      rootCategories={rootCategories}
      collections={collections.slice(0, NAV_PANEL_LIMIT)}
      sellers={sellers}
      basePath={basePath}
      locale={locale as Locale}
    />
  );
}

async function StorefrontCategoryNavigation({
  basePath,
  country,
  locale,
}: StorefrontNavigationProps) {
  const rootCategories = await getRootCategories(country, locale);

  if (rootCategories.length === 0) return null;

  return (
    <nav aria-label="Category navigation" className="sr-only">
      <CategoryLinks categories={rootCategories} basePath={basePath} />
    </nav>
  );
}

async function StorefrontSearchCategories({
  basePath,
  country,
  locale,
}: StorefrontNavigationProps) {
  const rootCategories = await getRootCategories(country, locale);

  return (
    <HeaderSearchCategories
      rootCategories={rootCategories}
      basePath={basePath}
      locale={locale as Locale}
    />
  );
}

async function StorefrontFooterCategoryLinks({
  basePath,
  country,
  locale,
}: StorefrontNavigationProps) {
  const rootCategories = await getRootCategories(country, locale);

  return (
    <FooterCategoryLinks rootCategories={rootCategories} basePath={basePath} />
  );
}

async function StorefrontFooterPolicyLinks({
  basePath,
  country,
  locale,
}: StorefrontNavigationProps) {
  const policies = await getPolicyLinks(country, locale);

  return <FooterPolicyLinks policies={policies} basePath={basePath} />;
}

export default async function StorefrontLayout({
  children,
  params,
}: StorefrontLayoutProps) {
  const { country, locale } = routeParams(await params);
  const basePath = `/${country}/${locale}`;

  return (
    <>
      <SkipLink />
      <Header
        basePath={basePath}
        locale={locale as Locale}
        mobileNavigation={
          <Suspense fallback={<MobileNavigationFallback />}>
            <StorefrontMobileNavigation
              basePath={basePath}
              country={country}
              locale={locale}
            />
          </Suspense>
        }
        desktopNavigation={
          <Suspense fallback={null}>
            <StorefrontDesktopNavigation
              basePath={basePath}
              country={country}
              locale={locale}
            />
          </Suspense>
        }
        searchSuggestions={
          <Suspense fallback={null}>
            <StorefrontSearchCategories
              basePath={basePath}
              country={country}
              locale={locale}
            />
          </Suspense>
        }
      />
      <Suspense fallback={null}>
        <StorefrontCategoryNavigation
          basePath={basePath}
          country={country}
          locale={locale}
        />
      </Suspense>
      <MainContent className="flex-1">{children}</MainContent>
      <Footer
        basePath={basePath}
        locale={locale as Locale}
        categoryLinks={
          <Suspense fallback={<FooterCategoryLinksFallback />}>
            <StorefrontFooterCategoryLinks
              basePath={basePath}
              country={country}
              locale={locale}
            />
          </Suspense>
        }
        policyLinks={
          <Suspense fallback={null}>
            <StorefrontFooterPolicyLinks
              basePath={basePath}
              country={country}
              locale={locale}
            />
          </Suspense>
        }
      />
    </>
  );
}
