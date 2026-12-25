import type { Collection, LocaleCode } from "@spree/sdk";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { IntentLink } from "@/components/navigation/IntentLink";
import { customFieldText } from "@/lib/custom-fields";
import { cn } from "@/lib/utils";

/** The collection fields the hero reads; see `heroContent`. */
export type HeroCollection = Pick<
  Collection,
  | "name"
  | "permalink"
  | "description"
  | "image_url"
  | "image_alt"
  | "custom_fields"
>;

interface HeroSectionProps {
  basePath: string;
  locale: LocaleCode;
  /** The first collection in the merchant's order, or null when there is none. */
  collection: HeroCollection | null;
}

interface HeroContent {
  eyebrow: string | null;
  title: string;
  description: string | null;
  ctaLabel: string;
  href: string;
  imageUrl: string | null;
  imageAlt: string;
}

/**
 * What the hero shows. The merchant controls it from the first collection:
 * its name is the eyebrow, the `hero_headline` custom field the headline,
 * its description the paragraph, `hero_cta_label` the link text and its
 * image the background. Without a headline the name becomes the headline;
 * without a collection the hero shows the store's own copy and links to
 * every product.
 */
export function heroContent(
  collection: HeroCollection | null,
  basePath: string,
  fallback: {
    eyebrow: string;
    title: string;
    description: string;
    cta: string;
  },
): HeroContent {
  if (!collection) {
    return {
      eyebrow: fallback.eyebrow,
      title: fallback.title,
      description: fallback.description,
      ctaLabel: fallback.cta,
      href: `${basePath}/products`,
      imageUrl: null,
      imageAlt: "",
    };
  }

  const headline = customFieldText(collection.custom_fields, "hero_headline");
  const description = collection.description?.trim();

  return {
    eyebrow: headline ? collection.name : null,
    title: headline ?? collection.name,
    description: description || null,
    ctaLabel:
      customFieldText(collection.custom_fields, "hero_cta_label") ??
      fallback.cta,
    href: `${basePath}/collections/${collection.permalink}`,
    imageUrl: collection.image_url,
    imageAlt: collection.image_alt ?? "",
  };
}

/**
 * Full-height campaign banner. With an image it is the background under a
 * light scrim, the headline set large at the bottom left; without one the
 * banner is a shorter dark band.
 */
export async function HeroSection({
  basePath,
  locale,
  collection,
}: HeroSectionProps) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "home",
  });
  const content = heroContent(collection, basePath, {
    eyebrow: t("heroEyebrow"),
    title: t("heroTitle"),
    description: t("heroDescription"),
    cta: t("heroCta"),
  });
  const hasImage = Boolean(content.imageUrl);

  return (
    <section className="bg-background">
      <div
        className={cn(
          "relative isolate overflow-hidden",
          !hasImage && "bg-foreground",
        )}
      >
        {content.imageUrl && (
          <>
            <Image
              src={content.imageUrl}
              alt={content.imageAlt}
              fill
              priority
              sizes="100vw"
              className="object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-black/5"
            />
          </>
        )}
        <div
          className={cn(
            "relative flex items-end px-5 pt-24 pb-10 md:px-8 md:pb-16",
            // The rest of the screen below the sticky header, so the text at
            // the bottom is above the fold; it grows if the text needs more.
            hasImage
              ? "min-h-[calc(100svh-var(--site-header-height))]"
              : "min-h-[60svh]",
          )}
        >
          <div className="max-w-5xl text-white">
            {content.eyebrow && (
              <p className="inline-flex border-b border-white/80 pb-1 text-[0.8125rem] font-light text-white/90 uppercase">
                {content.eyebrow}
              </p>
            )}
            <h1
              className={cn(
                "text-display break-words text-balance text-white",
                content.eyebrow && "mt-5",
              )}
            >
              {content.title}
            </h1>
            {content.description && (
              <p className="mt-5 max-w-xl text-body text-white/90 md:text-lg md:font-light">
                {content.description}
              </p>
            )}
            <div className="mt-8">
              <IntentLink
                href={content.href}
                className="inline-flex border-b border-white pb-1 text-[0.8125rem] font-normal text-white uppercase transition-colors hover:border-white/60 hover:text-white/80 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-transparent"
              >
                {content.ctaLabel}
              </IntentLink>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
