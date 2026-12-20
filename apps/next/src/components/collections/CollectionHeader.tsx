import type { Collection } from "@spree/sdk";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ListingHeader } from "@/components/products/ProductListing";

interface CollectionHeaderProps {
  collection: Collection;
  basePath: string;
  locale: Locale;
  /** The product count beside the title, usually a <ListingCount />. */
  count?: ReactNode;
}

/** Banner image, breadcrumb, name and description of a collection page. */
export async function CollectionHeader({
  collection,
  basePath,
  locale,
  count,
}: CollectionHeaderProps): Promise<React.JSX.Element> {
  const [t, tNavigation] = await Promise.all([
    getTranslations({ locale, namespace: "collections" }),
    getTranslations({ locale, namespace: "navigation" }),
  ]);
  const description = collection.description_html ? (
    <div
      className="prose max-w-none text-body font-light text-inherit prose-p:my-0 prose-a:text-inherit"
      // Rich text is sanitized by Spree when it is saved.
      dangerouslySetInnerHTML={{ __html: collection.description_html }}
    />
  ) : (
    collection.description || undefined
  );

  return (
    <ListingHeader
      variant="banner"
      title={collection.name}
      description={description}
      breadcrumbs={[
        { label: t("allCollections"), href: `${basePath}/collections` },
        { label: collection.name },
      ]}
      breadcrumbLabel={tNavigation("breadcrumb")}
      imageUrl={collection.image_url}
      count={count}
      className="mb-4 md:mb-6"
    />
  );
}
