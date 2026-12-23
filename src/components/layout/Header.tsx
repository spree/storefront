import type { Category, Collection, Seller } from "@spree/sdk";
import dynamic from "next/dynamic";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { CartButton } from "@/components/layout/CartButton";
import {
  DesktopMegaMenu,
  type DesktopMenuLink,
} from "@/components/layout/DesktopMegaMenu";
import { headerIconActionClass } from "@/components/layout/link-styles";
import { toNavCategories } from "@/components/layout/navigation";
import { SearchToggle } from "@/components/layout/SearchToggle";
import { StoreLogo } from "@/components/layout/StoreLogo";
import { WishlistLink } from "@/components/layout/WishlistLink";
import { User } from "@/components/ui/icons";
import { getStore } from "@/lib/data/store";
import {
  isDemoStore,
  isMarketplaceEnabled,
  isWholesaleEnabled,
} from "@/lib/spree";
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
  collections?: Collection[];
  sellers?: Seller[];
  basePath: string;
  locale: Locale;
}

/** The top-level categories and the store's other sections, inline from `xl`. */
export async function HeaderDesktopNavigation({
  rootCategories,
  collections = [],
  sellers = [],
  basePath,
  locale,
}: HeaderDesktopNavigationProps) {
  const t = await getTranslations({ locale, namespace: "header" });
  const links: DesktopMenuLink[] = [
    {
      key: "collections",
      href: `${basePath}/collections`,
      label: t("collections"),
      items: collections.map((collection) => ({
        id: collection.id,
        name: collection.name,
        href: `${basePath}/collections/${collection.permalink}`,
        image_url: collection.square_image_url ?? collection.image_url,
      })),
    },
    ...(isMarketplaceEnabled()
      ? [
          {
            key: "sellers",
            href: `${basePath}/sellers`,
            label: t("sellers"),
            items: sellers.map((seller) => ({
              id: seller.id,
              name: seller.name,
              href: `${basePath}/sellers/${seller.slug}`,
              image_url: seller.cover_photo_url,
            })),
          },
        ]
      : []),
    ...(isWholesaleEnabled()
      ? [
          {
            key: "wholesale",
            href: `${basePath}/wholesale`,
            label: t("wholesale"),
          },
        ]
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
}

export function HeaderMobileMenu({
  rootCategories,
  collections,
  basePath,
}: HeaderMobileMenuProps) {
  return (
    <LazyMobileMenu
      rootCategories={toNavCategories(rootCategories)}
      collections={collections}
      basePath={basePath}
      wholesaleEnabled={isWholesaleEnabled()}
      marketplaceEnabled={isMarketplaceEnabled()}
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
          <Link
            key={category.id}
            href={`${basePath}/c/${category.permalink}`}
            className="inline-flex min-h-9 items-center rounded-full border border-border px-4 text-sm font-light text-foreground transition-colors hover:not-focus-visible:border-foreground/40 focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 motion-reduce:transition-none"
          >
            {category.name}
          </Link>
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
        messages={[isDemoStore() ? ta("demoStore") : ta("newArrivals")]}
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
            {desktopNavigation}
          </div>
          <div className="ml-auto flex items-center gap-6">
            <SearchToggle basePath={basePath} suggestions={searchSuggestions} />
            <WishlistLink
              href={`${basePath}/account/wishlist`}
              className="hidden xl:inline-flex"
            />
            <Link
              href={`${basePath}/account`}
              aria-label={t("account")}
              className={cn(headerIconActionClass, "hidden xl:inline-flex")}
            >
              <User aria-hidden="true" className="size-6" />
            </Link>
            <CartButton />
            <div className="flex items-center xl:hidden">
              {mobileNavigation}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
