import type { Category, LocaleCode } from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { IntentLink } from "@/components/navigation/IntentLink";
import { ListingHeader } from "@/components/products/ProductListing";

const TAB_CLASS_NAME =
  "-mb-px inline-flex h-12 shrink-0 items-center border-b border-transparent text-body font-light whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground";

interface CategoryBannerProps {
  category: Category;
  basePath: string;
  locale: LocaleCode;
  /** The product count beside the title; passed through the cache. */
  count?: ReactNode;
}

export async function CategoryBanner({
  category,
  basePath,
  locale,
  count,
}: CategoryBannerProps) {
  "use cache: remote";
  cacheLife("minutes");
  cacheTag("category-banner");

  const [t, tProducts] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "navigation" }),
    getTranslations({ locale: locale as Locale, namespace: "products" }),
  ]);

  // Ancestors come from the API in order from the root to the parent.
  const breadcrumbs = [
    { label: t("home"), href: basePath },
    ...(category.ancestors ?? []).map((ancestor) => ({
      label: ancestor.name,
      href: `${basePath}/c/${ancestor.permalink}`,
    })),
    { label: category.name },
  ];

  const children = category.children ?? [];

  return (
    <ListingHeader
      variant="banner"
      title={category.name}
      description={category.description || undefined}
      breadcrumbs={breadcrumbs}
      breadcrumbLabel={t("breadcrumb")}
      imageUrl={category.image_url}
      count={count}
    >
      {children.length > 0 && (
        <nav
          aria-label={tProducts("subcategoriesHeading")}
          className="mt-8 border-b border-border md:mt-12"
        >
          <ul className="-mb-px flex gap-6 overflow-x-auto [scrollbar-width:none] md:gap-8 [&::-webkit-scrollbar]:hidden">
            <li>
              <Link
                href={`${basePath}/c/${category.permalink}`}
                aria-current="page"
                className={`${TAB_CLASS_NAME} border-foreground text-foreground`}
              >
                {tProducts("allProducts")}
              </Link>
            </li>
            {children.map((child) => (
              <li key={child.id}>
                <IntentLink
                  href={`${basePath}/c/${child.permalink}`}
                  className={`${TAB_CLASS_NAME} text-muted-foreground hover:text-foreground`}
                >
                  {child.name}
                </IntentLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </ListingHeader>
  );
}
