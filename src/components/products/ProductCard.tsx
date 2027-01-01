"use client";

import type { CurrencyCode, Product } from "@spree/sdk";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { type MouseEvent, memo, useState } from "react";
import { IntentLink } from "@/components/navigation/IntentLink";
import { HiddenPricePrompt } from "@/components/products/HiddenPricePrompt";
import { ProductVariantSwatches } from "@/components/products/ProductVariantSwatches";
import { ProductImage } from "@/components/ui/product-image";
import { WishlistButton } from "@/components/wishlist/WishlistButton";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { track } from "@/lib/analytics";
import { strikethroughAmount } from "@/lib/utils/price";
import {
  getCardHoverMedia,
  getInitialCardVariantId,
  getProductColorVariants,
  hoverImageUrl,
  productCardHref,
} from "@/lib/utils/product-card";
import { saveProductCardContext } from "@/lib/utils/product-card-context";

/**
 * Where the card sits, which only sets the image `sizes`: `listing` is a
 * product grid, `default` a carousel or shelf, whose slides are wider on a
 * phone. Both look and behave the same; swatches and the hover image show
 * wherever the product's variants and media were fetched.
 */
type ProductCardVariant = "default" | "listing";

interface ProductCardProps {
  product: Product;
  basePath?: string;
  categoryId?: string;
  index?: number;
  listId?: string;
  listName?: string;
  fetchPriority?: "high" | "low" | "auto";
  /** Optional currency used for analytics; omit to skip the product_selected event. */
  currency?: CurrencyCode;
  variant?: ProductCardVariant;
}

const PRODUCT_CARD_SIZES: Record<ProductCardVariant, string> = {
  default: "(min-width: 1024px) 25vw, (min-width: 640px) 42vw, 72vw",
  listing: "(min-width: 1280px) 25vw, (min-width: 768px) 33.333vw, 50vw",
};

/** Whole percent the current price is below the struck-through one. */
function discountPercent(amount: string, struck: string): number | null {
  const current = Number(amount);
  const original = Number(struck);
  if (!Number.isFinite(current) || !Number.isFinite(original)) return null;
  if (original <= 0 || current >= original) return null;
  const percent = Math.round((1 - current / original) * 100);
  return percent > 0 ? percent : null;
}

export const ProductCard = memo(function ProductCard({
  product,
  basePath = "",
  categoryId,
  index,
  listId,
  listName,
  fetchPriority,
  currency,
  variant = "default",
}: ProductCardProps) {
  const t = useTranslations("products");
  // A swatch the shopper hovered, focused or clicked. The card shows that
  // variant, or the default one until then, and the product page opens on it.
  // Variants are present only when the listing expands them; without them the
  // card shows the product.
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    null,
  );
  const variants = product.variants ?? [];
  const initialVariantId = getInitialCardVariantId(product);
  const displayVariant =
    variants.find((candidate) => candidate.id === selectedVariantId) ??
    variants.find((candidate) => candidate.id === initialVariantId) ??
    null;
  const activeVariantId = displayVariant?.id ?? null;
  const colorVariants = getProductColorVariants(variants, initialVariantId);
  const offer = displayVariant ?? product;
  const imageUrl =
    displayVariant?.thumbnail_url || product.thumbnail_url || null;
  const hoverMedia = imageUrl
    ? getCardHoverMedia(product.media, activeVariantId)
    : null;
  const hoverUrl = hoverMedia ? hoverImageUrl(hoverMedia) : null;

  const formatMoney = useFormatMoney();
  const price = offer.price;
  const displayPrice = price
    ? formatMoney(price.amount, price.currency, { unitPrice: true })
    : null;
  const struckAmount = strikethroughAmount(price, offer.original_price);
  const onSale = struckAmount !== null;
  const strikethroughPrice =
    price && struckAmount
      ? formatMoney(struckAmount, price.currency, { unitPrice: true })
      : null;
  const percentOff =
    price?.amount && struckAmount
      ? discountPercent(price.amount, struckAmount)
      : null;
  const saleLabel =
    percentOff === null ? t("sale") : t("discount", { percent: percentOff });

  const pickedVariantId =
    selectedVariantId && selectedVariantId !== product.default_variant_id
      ? selectedVariantId
      : null;

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // Only a click that opens the page in this tab: a new tab or window does
    // not share this tab's session storage, and the context left behind
    // could reach a later visit here. Saved even when empty, so it replaces
    // whatever an earlier click left.
    const sameTab =
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey;
    if (sameTab) {
      saveProductCardContext({
        productId: product.id,
        variantId: pickedVariantId,
        categoryId: categoryId ?? null,
      });
    }
    if (index != null && listId && listName && currency) {
      track({
        type: "product_selected",
        product,
        variant: pickedVariantId ? displayVariant : null,
        listId,
        listName,
        index,
        currency,
      });
    }
  };

  // The line under the name: the colour the card shows, else the chosen
  // variant's option values, else the product's first category.
  const variantLabel = displayVariant?.option_values?.length
    ? (colorVariants.find(({ variant }) => variant.id === activeVariantId)
        ?.optionValue.label ??
      displayVariant.option_values.map((value) => value.label).join(" / "))
    : null;
  const secondaryLine = variantLabel || product.categories?.[0]?.name || null;
  const wishlistVariantId = activeVariantId ?? product.default_variant_id;

  return (
    <article className="group relative isolate min-w-0">
      <div className="relative aspect-square w-full overflow-hidden bg-muted">
        {(onSale || !offer.purchasable) && (
          <div className="absolute top-3 left-3 z-10 flex flex-wrap gap-1.5">
            {onSale && (
              <span className="pointer-events-none rounded-full bg-background px-3 py-1 text-xs font-normal text-foreground">
                {saleLabel}
              </span>
            )}
            {!offer.purchasable && (
              <span className="pointer-events-none rounded-full bg-background px-3 py-1 text-xs font-normal text-muted-foreground">
                {t("outOfStock")}
              </span>
            )}
          </div>
        )}
        <ProductImage
          src={imageUrl}
          alt={product.name}
          fill
          className="object-cover object-center"
          sizes={PRODUCT_CARD_SIZES[variant]}
          fallbackLabel={t("noImageAvailable")}
          fetchPriority={fetchPriority}
        />
        {hoverUrl && (
          // The next image fades in while the card is hovered. Only where a
          // pointer can hover: `hidden` keeps touch screens from loading it.
          // Hovering the swatches previews a colour, so it stays out then.
          <div
            aria-hidden="true"
            className="absolute inset-0 hidden opacity-0 transition-opacity duration-300 motion-reduce:transition-none [@media(hover:hover)]:block group-hover:opacity-100 group-has-[fieldset:hover]:opacity-0"
          >
            <Image
              src={hoverUrl}
              alt=""
              fill
              className="object-cover object-center"
              sizes={PRODUCT_CARD_SIZES[variant]}
            />
          </div>
        )}
        {wishlistVariantId && (
          // Above the stretched link so the heart takes its own clicks.
          <WishlistButton
            productId={product.id}
            variantId={wishlistVariantId}
            productName={product.name}
            className="absolute top-3 right-3 z-20"
          />
        )}
      </div>

      <div className="min-h-20 space-y-0.5 pt-4">
        <h3 className="line-clamp-2 text-body font-light text-foreground">
          {/* Stretched link: the ::after overlay keeps the whole card
              clickable without wrapping the content in an <a> —
              HiddenPricePrompt renders its own link, and anchors can't
              nest. */}
          <IntentLink
            href={productCardHref({ basePath, product })}
            className="text-foreground after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-1 focus-visible:after:ring-foreground"
            onClick={handleClick}
          >
            {product.name}
          </IntentLink>
        </h3>

        {secondaryLine && (
          <p className="truncate text-sm text-muted-foreground">
            {secondaryLine}
          </p>
        )}

        <p className="flex max-w-full flex-wrap items-baseline gap-x-2 gap-y-1 pt-0.5 text-body font-light text-foreground">
          {displayPrice ? (
            <span>{displayPrice}</span>
          ) : (
            // Says why the store withholds the price; nothing when it is
            // simply missing.
            <HiddenPricePrompt access={offer.pricing_access} />
          )}
          {onSale && strikethroughPrice && (
            <span className="text-sm text-muted-foreground line-through">
              {strikethroughPrice}
            </span>
          )}
        </p>

        {colorVariants.length > 0 && (
          <ProductVariantSwatches
            activeVariantId={activeVariantId}
            colorVariants={colorVariants}
            label={t("productColors")}
            onVariantChange={setSelectedVariantId}
          />
        )}
      </div>
    </article>
  );
});
