import type { Category, Collection, LocaleCode } from "@spree/sdk";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { cache, type ReactNode, Suspense } from "react";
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
import { type RouteCountry, storeApiOptions } from "@/lib/codes";
import { getCategories } from "@/lib/data/categories";
import { getCollections } from "@/lib/data/collections";
import { getPolicyLinks } from "@/lib/data/policy-links";
import { withTimeout } from "@/lib/utils/with-timeout";

interface SiteRegionProps {
  country: RouteCountry;
  locale: LocaleCode;
}

interface SiteNavigationProps extends SiteRegionProps {
  basePath: string;
}

const EMPTY_CATEGORIES: Category[] = [];
const EMPTY_COLLECTIONS: Collection[] = [];

/** Collections listed in the menu; the rest are one "View all" away. */
const NAV_COLLECTION_LIMIT = 24;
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
        console.error("SiteLayout: failed to load categories", error);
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
        fields: ["id", "name", "permalink"],
      },
      storeApiOptions({ country, locale }),
    )
      .then((res) => res.data)
      .catch((error) => {
        unstable_rethrow(error);
        console.error("SiteLayout: failed to load collections", error);
        return EMPTY_COLLECTIONS;
      });

    return withTimeout(
      collections,
      NAV_COLLECTION_DEADLINE_MS,
      EMPTY_COLLECTIONS,
    );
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

async function SiteMobileNavigation({
  basePath,
  country,
  locale,
}: SiteNavigationProps) {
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

async function SiteDesktopNavigation({
  basePath,
  country,
  locale,
}: SiteNavigationProps) {
  const rootCategories = await getRootCategories(country, locale);

  return (
    <HeaderDesktopNavigation
      rootCategories={rootCategories}
      basePath={basePath}
      locale={locale as Locale}
    />
  );
}

async function SiteCategoryNavigation({
  basePath,
  country,
  locale,
}: SiteNavigationProps) {
  const rootCategories = await getRootCategories(country, locale);

  if (rootCategories.length === 0) return null;

  return (
    <nav aria-label="Category navigation" className="sr-only">
      <CategoryLinks categories={rootCategories} basePath={basePath} />
    </nav>
  );
}

async function SiteSearchCategories({
  basePath,
  country,
  locale,
}: SiteNavigationProps) {
  const rootCategories = await getRootCategories(country, locale);

  return (
    <HeaderSearchCategories
      rootCategories={rootCategories}
      basePath={basePath}
      locale={locale as Locale}
    />
  );
}

async function SiteFooterCategoryLinks({
  basePath,
  country,
  locale,
}: SiteNavigationProps) {
  const rootCategories = await getRootCategories(country, locale);

  return (
    <FooterCategoryLinks rootCategories={rootCategories} basePath={basePath} />
  );
}

async function SiteFooterPolicyLinks({
  basePath,
  country,
  locale,
}: SiteNavigationProps) {
  const policies = await getPolicyLinks(country, locale);

  return <FooterPolicyLinks policies={policies} basePath={basePath} />;
}

/** The site footer with its links. The wholesale portal pairs it with its own header. */
export function SiteFooter({ country, locale }: SiteRegionProps) {
  const basePath = `/${country}/${locale}`;

  return (
    <Footer
      basePath={basePath}
      locale={locale as Locale}
      categoryLinks={
        <Suspense fallback={<FooterCategoryLinksFallback />}>
          <SiteFooterCategoryLinks
            basePath={basePath}
            country={country}
            locale={locale}
          />
        </Suspense>
      }
      policyLinks={
        <Suspense fallback={null}>
          <SiteFooterPolicyLinks
            basePath={basePath}
            country={country}
            locale={locale}
          />
        </Suspense>
      }
    />
  );
}

/**
 * The store's page frame: skip link, header, main landmark and footer. The
 * storefront layout uses it, and so do the wholesale pages outside the portal
 * (application, sign-in, pending). It renders no wrapper, because <body> is the
 * column that <MainContent> grows in.
 */
export function SiteLayout({
  children,
  country,
  locale,
}: SiteRegionProps & { children: ReactNode }) {
  const basePath = `/${country}/${locale}`;

  return (
    <>
      <SkipLink />
      <Header
        basePath={basePath}
        locale={locale as Locale}
        mobileNavigation={
          <Suspense fallback={<MobileNavigationFallback />}>
            <SiteMobileNavigation
              basePath={basePath}
              country={country}
              locale={locale}
            />
          </Suspense>
        }
        desktopNavigation={
          <Suspense fallback={null}>
            <SiteDesktopNavigation
              basePath={basePath}
              country={country}
              locale={locale}
            />
          </Suspense>
        }
        searchSuggestions={
          <Suspense fallback={null}>
            <SiteSearchCategories
              basePath={basePath}
              country={country}
              locale={locale}
            />
          </Suspense>
        }
      />
      <Suspense fallback={null}>
        <SiteCategoryNavigation
          basePath={basePath}
          country={country}
          locale={locale}
        />
      </Suspense>
      <MainContent className="flex-1">{children}</MainContent>
      <SiteFooter country={country} locale={locale} />
    </>
  );
}
