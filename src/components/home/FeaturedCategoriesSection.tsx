import type { Category, LocaleCode } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { HomeSectionMessage } from "@/components/home/HomeSectionMessage";
import { ForgetPageOnLeave } from "@/components/navigation/ForgetPageOnLeave";
import { IntentLink } from "@/components/navigation/IntentLink";
import { CategoryImage } from "@/components/ui/category-image";
import { type RouteCountry, storeApiOptions } from "@/lib/codes";
import { getCategories } from "@/lib/data/categories";

/** Category cards on the home page. */
const FEATURED_CATEGORY_LIMIT = 6;
/** Categories looked at to find ones with an image. */
const FEATURED_CATEGORY_CANDIDATES = 48;

interface FeaturedCategoriesSectionProps {
  basePath: string;
  locale: LocaleCode;
  country: RouteCountry;
}

/**
 * A grid of category cards, in the store's order with the categories that
 * have an image first.
 */
export async function FeaturedCategoriesSection({
  basePath,
  locale,
  country,
}: FeaturedCategoriesSectionProps) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "home",
  });
  const categories = await loadFeaturedCategories(locale, country);

  let content: ReactNode;
  if (categories === null) {
    content = (
      <>
        <HomeSectionMessage
          title={t("categoriesLoadFailed")}
          description={t("categoriesLoadFailedDescription")}
        />
        <ForgetPageOnLeave />
      </>
    );
  } else if (categories.length === 0) {
    content = (
      <HomeSectionMessage
        title={t("noCategories")}
        description={t("noCategoriesDescription")}
      />
    );
  } else {
    content = categories.map((category) => {
      const imageUrl = categoryImageUrl(category);
      return (
        <IntentLink
          key={category.id}
          href={`${basePath}/c/${category.permalink}`}
          className="group block text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-offset-4"
        >
          <div className="relative aspect-square overflow-hidden bg-muted">
            {imageUrl ? (
              <CategoryImage
                src={imageUrl}
                alt={category.name}
                fill
                sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                className="h-full w-full object-cover object-center transition duration-700 motion-reduce:transition-none group-hover:scale-[1.03]"
              />
            ) : (
              <div className="h-full w-full bg-muted" />
            )}
          </div>
          <div className="flex items-baseline justify-between gap-4 pt-4">
            <h3 className="min-w-0 text-xl font-light tracking-tight break-words md:text-2xl">
              {category.name}
            </h3>
            <span className="shrink-0 text-[0.8125rem] uppercase underline decoration-1 underline-offset-4">
              {t("shopAll")}
            </span>
          </div>
        </IntentLink>
      );
    });
  }

  return (
    <section className="bg-background py-16 md:py-24">
      <div className="px-5 pb-8 md:px-8 md:pb-10">
        <h2 className="text-2xl font-light tracking-tight text-foreground md:text-3xl">
          {t("featuredCategories")}
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-x-5 gap-y-10 px-5 sm:grid-cols-2 md:px-8 lg:grid-cols-3">
        {content}
      </div>
    </section>
  );
}

function categoryImageUrl(category: Category): string | null {
  return category.image_url ?? category.square_image_url;
}

/** Categories for the grid, or `null` when they could not be loaded. */
async function loadFeaturedCategories(
  locale: LocaleCode,
  country: RouteCountry,
): Promise<Category[] | null> {
  try {
    const { data } = await getCategories(
      { limit: FEATURED_CATEGORY_CANDIDATES },
      storeApiOptions({ country, locale }),
    );
    const withImages = data.filter(categoryImageUrl);
    const withoutImages = data.filter(
      (category) => !categoryImageUrl(category),
    );
    return [...withImages, ...withoutImages].slice(0, FEATURED_CATEGORY_LIMIT);
  } catch (error) {
    unstable_rethrow(error);
    console.error("Home: failed to load featured categories", error);
    return null;
  }
}
