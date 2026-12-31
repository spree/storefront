import type { Category, Collection } from "@spree/sdk";
import dynamic from "next/dynamic";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { type ReactNode, Suspense } from "react";
import { BuyingForOffer } from "@/components/company/BuyingForOffer";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { CartButton } from "@/components/layout/CartButton";
import { CatalogOnly } from "@/components/layout/CatalogOnly";
import {
  DesktopMegaMenu,
  type DesktopMenuLink,
} from "@/components/layout/DesktopMegaMenu";
import { headerIconActionClass } from "@/components/layout/link-styles";
import { toNavCategories } from "@/components/layout/navigation";
import { SearchToggle } from "@/components/layout/SearchToggle";
import { StoreLogo } from "@/components/layout/StoreLogo";
import { WishlistLink } from "@/components/layout/WishlistLink";
import { IntentLink } from "@/components/navigation/IntentLink";
import { User } from "@/components/ui/icons";
import { showsSellers } from "@/lib/data/seller-pages";
import { getStore } from "@/lib/data/store";
import { cn } from "@/lib/utils";

const LazyMobileMenu = dynamic(
  () =>
    import("@/components/layout/MobileMenu").then((mod) => ({
      default: mod.MobileMenu,
    })),
  {
    loading: () => <div aria-hidden="true" className="size-6 xl:hidden" />,
  },
);

const LazyRegionPreferences = dynamic(
  () =>
    import("@/components/layout/RegionPreferences").then((mod) => ({
      default: mod.RegionPreferences,
    })),
  { loading: () => null },
);

interface HeaderProps {
  basePath: string;
  locale: Locale;
  /** Shown below `xl`: the menu button and its drawer. */
  mobileNavigation: ReactNode;
  /** Shown from `xl`: the category links and their panels. */
  desktopNavigation: ReactNode;
  /** Shown in the search drawer before a query is typed. */
  searchSuggestions?: ReactNode;
}

interface HeaderDesktopNavigationProps {
  rootCategories: Category[];
  basePath: string;
  locale: Locale;
}

/** The top-level categories and the store's other sections, inline from `xl`. */
export async function HeaderDesktopNavigation({
  rootCategories,
  basePath,
  locale,
}: HeaderDesktopNavigationProps) {
  const [t, sellersShown] = await Promise.all([
    getTranslations({ locale, namespace: "header" }),
    showsSellers(locale),
  ]);
  const links: DesktopMenuLink[] = [
    {
      key: "collections",
      href: `${basePath}/collections`,
      label: t("collections"),
    },
    ...(sellersShown
      ? [{ key: "sellers", href: `${basePath}/sellers`, label: t("sellers") }]
      : []),
  ];

  return (
    <DesktopMegaMenu
      categories={toNavCategories(rootCategories)}
      links={links}
      basePath={basePath}
    />
  );
}

interface HeaderMobileMenuProps {
  rootCategories: Category[];
  collections?: Collection[];
  basePath: string;
  locale: Locale;
}

export async function HeaderMobileMenu({
  rootCategories,
  collections,
  basePath,
  locale,
}: HeaderMobileMenuProps) {
  return (
    <LazyMobileMenu
      rootCategories={toNavCategories(rootCategories)}
      collections={collections}
      basePath={basePath}
      sellersShown={await showsSellers(locale)}
      buyingFor={
        <Suspense fallback={null}>
          <BuyingForOffer variant="menu" />
        </Suspense>
      }
    />
  );
}

interface HeaderSearchCategoriesProps {
  rootCategories: Category[];
  basePath: string;
  locale: Locale;
}

/** The top-level categories as chips in the search drawer. */
export async function HeaderSearchCategories({
  rootCategories,
  basePath,
  locale,
}: HeaderSearchCategoriesProps) {
  if (rootCategories.length === 0) return null;
  const t = await getTranslations({ locale, namespace: "search" });

  return (
    <section className="space-y-4">
      <h2 className="text-[0.8125rem] leading-4 font-normal uppercase text-muted-foreground">
        {t("categories")}
      </h2>
      <div className="flex flex-wrap gap-2">
        {rootCategories.map((category) => (
          <IntentLink
            key={category.id}
            href={`${basePath}/c/${category.permalink}`}
            className="inline-flex min-h-9 items-center rounded-full border border-border px-4 text-sm font-light text-foreground transition-colors hover:not-focus-visible:border-foreground/40 focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none"
          >
            {category.name}
          </IntentLink>
        ))}
      </div>
    </section>
  );
}

export async function Header({
  basePath,
  locale,
  mobileNavigation,
  desktopNavigation,
  searchSuggestions,
}: HeaderProps) {
  const [t, ta, store] = await Promise.all([
    getTranslations({ locale, namespace: "header" }),
    getTranslations({ locale, namespace: "announcement" }),
    getStore(locale),
  ]);

  return (
    <header className="sticky top-0 z-30 bg-background">
      <AnnouncementBar
        label={ta("label")}
        messages={[ta("newArrivals")]}
        start={
          <Suspense fallback={null}>
            <BuyingForOffer variant="header" />
          </Suspense>
        }
        aside={<LazyRegionPreferences variant="header" />}
      />
      {/* Its height is --site-header-height in globals.css. */}
      <div className="border-b border-border bg-background">
        <div className="flex h-16 w-full items-center gap-6 px-5 md:px-8 xl:h-18 xl:gap-8">
          <Link
            href={basePath || "/"}
            aria-label={t("storeHome", { store: store.name })}
            className="inline-flex shrink-0 items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <StoreLogo name={store.name} logoUrl={store.logo_url} />
          </Link>
          <div className="hidden h-full min-w-0 flex-1 xl:block">
            <CatalogOnly>{desktopNavigation}</CatalogOnly>
          </div>
          <div className="ml-auto flex items-center gap-6">
            <CatalogOnly>
              <SearchToggle
                basePath={basePath}
                suggestions={searchSuggestions}
              />
              <WishlistLink
                href={`${basePath}/account/wishlist`}
                className="hidden xl:inline-flex"
              />
            </CatalogOnly>
            <Link
              href={`${basePath}/account`}
              aria-label={t("account")}
              className={cn(headerIconActionClass, "hidden xl:inline-flex")}
            >
              <User aria-hidden="true" className="size-6" />
            </Link>
            <CatalogOnly>
              <CartButton />
            </CatalogOnly>
            <div className="flex items-center xl:hidden">
              <CatalogOnly>{mobileNavigation}</CatalogOnly>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
