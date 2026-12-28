import type { Media, OptionValue, Product, Variant } from "@spree/sdk";
import { VARIANT_SEARCH_PARAM } from "@/lib/seo";

/** Products shown under "Related Products" on the product page. */
export const RELATED_PRODUCTS_LIMIT = 4;

/** One swatch on a product card: a colour value and the variant it shows. */
export type ProductColorVariant = {
  optionValue: OptionValue;
  variant: Variant;
};

/** Whether an option type reads as a colour, by its label and name. */
export function isColorOption(label: string): boolean {
  const normalizedLabel = label.toLowerCase();
  return (
    normalizedLabel.includes("color") ||
    normalizedLabel.includes("colour") ||
    normalizedLabel.includes("finish")
  );
}

function isColorOptionValue(optionValue: OptionValue): boolean {
  return isColorOption(
    `${optionValue.option_type_label} ${optionValue.option_type_name}`,
  );
}

function getColorOptionValue(variant: Variant): OptionValue | null {
  return (variant.option_values ?? []).find(isColorOptionValue) ?? null;
}

type VariantPriority = readonly [
  commerceValid: number,
  isDefault: number,
  matchesDefaultCombination: number,
  hasImage: number,
];

function getVariantPriority(
  variant: Variant,
  defaultVariantId: string | null,
  defaultOptionValues: Map<string, string>,
): VariantPriority {
  const matchesDefaultCombination = Array.from(defaultOptionValues).every(
    ([optionTypeId, optionValueId]) =>
      (variant.option_values ?? []).some(
        (optionValue) =>
          optionValue.option_type_id === optionTypeId &&
          optionValue.id === optionValueId,
      ),
  );

  return [
    variant.price?.amount && variant.purchasable ? 1 : 0,
    variant.id === defaultVariantId ? 1 : 0,
    matchesDefaultCombination ? 1 : 0,
    variant.thumbnail_url ? 1 : 0,
  ];
}

function compareVariantPriority(
  candidate: VariantPriority,
  current: VariantPriority,
): number {
  for (let index = 0; index < candidate.length; index += 1) {
    if (candidate[index] !== current[index]) {
      return candidate[index] - current[index];
    }
  }
  return 0;
}

/**
 * One variant per colour value, in the order the colours first appear. When
 * several variants share a colour (a colour in several sizes), the swatch
 * shows the best one: purchasable with a price, then the given default, then
 * the one matching the default's other options, then one with an image.
 * Variants without a colour option give no swatch.
 */
export function getProductColorVariants(
  variants: readonly Variant[],
  defaultVariantId: string | null,
): ProductColorVariant[] {
  const colorVariants = new Map<string, ProductColorVariant>();
  const defaultVariant = variants.find(
    (variant) => variant.id === defaultVariantId,
  );
  const defaultOptionValues = new Map(
    (defaultVariant?.option_values ?? [])
      .filter((optionValue) => !isColorOptionValue(optionValue))
      .map((optionValue) => [optionValue.option_type_id, optionValue.id]),
  );

  for (const variant of variants) {
    const optionValue = getColorOptionValue(variant);
    if (!optionValue) continue;

    const current = colorVariants.get(optionValue.id);
    if (!current) {
      colorVariants.set(optionValue.id, { optionValue, variant });
      continue;
    }

    const candidatePriority = getVariantPriority(
      variant,
      defaultVariantId,
      defaultOptionValues,
    );
    const currentPriority = getVariantPriority(
      current.variant,
      defaultVariantId,
      defaultOptionValues,
    );
    if (compareVariantPriority(candidatePriority, currentPriority) > 0) {
      colorVariants.set(optionValue.id, { optionValue, variant });
    }
  }

  return Array.from(colorVariants.values());
}

/** The variant a card shows first: the default variant, else the first one. */
export function getInitialCardVariantId(
  product: Pick<Product, "default_variant_id" | "variants">,
): string | null {
  const variants = product.variants ?? [];
  const defaultVariant = variants.find(
    (variant) => variant.id === product.default_variant_id,
  );
  return defaultVariant?.id ?? variants.at(0)?.id ?? null;
}

/**
 * Where a card links: the product page, with the category it was listed in
 * for the breadcrumb and the variant picked on the card. The default variant
 * is left out, since the page opens on it anyway.
 */
export function productCardHref({
  basePath,
  product,
  categoryId,
  selectedVariantId,
}: {
  basePath: string;
  product: Pick<Product, "slug" | "default_variant_id">;
  categoryId?: string;
  selectedVariantId?: string | null;
}): string {
  const params = new URLSearchParams();
  if (categoryId) params.set("category_id", categoryId);
  if (selectedVariantId && selectedVariantId !== product.default_variant_id) {
    params.set(VARIANT_SEARCH_PARAM, selectedVariantId);
  }
  const query = params.toString();
  return `${basePath}/products/${product.slug}${query ? `?${query}` : ""}`;
}

/** The product's category neighbours without the product itself. */
export function selectRelatedProducts<T extends Pick<Product, "id">>({
  currentProductId,
  limit,
  products,
}: {
  currentProductId: string;
  limit: number;
  products: readonly T[];
}): T[] {
  return products
    .filter((product) => product.id !== currentProductId)
    .slice(0, limit);
}

/**
 * The image a listing card swaps to on hover: the shown variant's next
 * image, else one of the product's shared images (those tied to no variant).
 * Another colour's photo is never used, so the hover can't show a colour the
 * card doesn't name. Without a variant, the product's second image.
 */
export function getCardHoverMedia(
  media: readonly Media[] | undefined,
  variantId: string | null,
): Media | null {
  const images = (media ?? []).filter(
    (item) => item.media_type === "image" && hoverImageUrl(item),
  );
  if (!variantId) return images[1] ?? null;

  const own = images.filter((item) => item.variant_ids?.includes(variantId));
  const shared = images.filter((item) => !item.variant_ids?.length);
  // The card shows the variant's first image, else the product's first.
  const shown = own[0] ?? shared[0];
  return [...own, ...shared].find((item) => item !== shown) ?? null;
}

/** The URL a card loads for a hover image; next/image resizes it. */
export function hoverImageUrl(media: Media): string | null {
  return media.large_url || media.original_url || null;
}
