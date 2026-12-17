"use client";

import type { Media, Product, Seller, Variant } from "@spree/sdk";
import { CircleCheckBig, CircleX, Loader2, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { QuantityPickerField } from "@/components/cart/QuantityPickerField";
import {
  EMPTY_RECIPIENT_DRAFT,
  GiftCardRecipientFields,
  isRecipientDraftComplete,
  recipientFromDraft,
} from "@/components/gift-cards/GiftCardRecipientFields";
import { HiddenPricePrompt } from "@/components/products/HiddenPricePrompt";
import { MediaGallery } from "@/components/products/MediaGallery";
import { ProductCustomFields } from "@/components/products/ProductCustomFields";
import { VariantPicker } from "@/components/products/VariantPicker";
import { Button } from "@/components/ui/button";
import { useCart } from "@/contexts/CartContext";
import { useHiddenPricing } from "@/contexts/HiddenPricingContext";
import { useStore } from "@/contexts/StoreContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import { trackAddToCart, trackViewItem } from "@/lib/analytics/gtm";
import {
  trackKlaviyoAddedToCart,
  trackKlaviyoViewedProduct,
} from "@/lib/analytics/klaviyo";
import { initialVariant, strikethroughAmount } from "@/lib/utils/price";

interface ProductDetailsProps {
  product: Product;
  basePath: string;
  /** Marketplace seller to credit under the title; omit to hide the line. */
  seller?: Pick<Seller, "name" | "slug"> | null;
  /**
   * The variant to show first, from a `?variant=` link. Read once on mount:
   * the server page keys this component by it.
   */
  initialVariantId?: string | null;
}

export function ProductDetails({
  product,
  basePath,
  seller,
  initialVariantId,
}: ProductDetailsProps) {
  const { addItem } = useCart();
  const { currency } = useStore();
  const t = useTranslations("products");
  const ts = useTranslations("sellers");
  const tw = useTranslations("wholesale");
  const formatMoney = useFormatMoney();
  // Non-null inside a HiddenPricingProvider (wholesale `prices_hidden`, guest
  // view): prices are null on purpose, and ordering is gated behind sign-in.
  const hiddenPricing = useHiddenPricing();
  const pricesHidden = hiddenPricing !== null;

  // Filter variants list
  const variants = useMemo(() => {
    return (product.variants || []).filter(Boolean);
  }, [product.variants]);

  const hasVariants = variants.length > 0;
  const optionTypes = product.option_types || [];

  const [selectedVariant, setSelectedVariant] = useState<Variant | null>(() =>
    initialVariant(product, initialVariantId),
  );

  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(false);
  const [recipientDraft, setRecipientDraft] = useState(EMPTY_RECIPIENT_DRAFT);
  const recipientReady =
    !product.gift_card || isRecipientDraftComplete(recipientDraft);

  const trackView = useEffectEvent(() => {
    // A `?variant=` link to another variant reports the one on screen; a
    // plain product view keeps reporting the product.
    const viewed =
      initialVariantId && selectedVariant?.id !== product.default_variant_id
        ? selectedVariant
        : null;
    trackViewItem(product, currency, viewed);
    trackKlaviyoViewedProduct(product, basePath, viewed);
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: a cart change hands over a new product object for the same product, which is not a new view
  useEffect(() => {
    trackView();
  }, [product.id]);

  const galleryImages = useMemo((): Media[] => {
    return product.media || [];
  }, [product.media]);

  const variantImageIndex = useMemo((): number | null => {
    if (!selectedVariant) return null;
    const index = galleryImages.findIndex((m) =>
      m.variant_ids.includes(selectedVariant.id),
    );
    return index >= 0 ? index : null;
  }, [selectedVariant, galleryImages]);

  const price = selectedVariant?.price ?? product.price;
  const originalPrice =
    selectedVariant?.original_price ?? product.original_price;
  const displayPrice = price
    ? formatMoney(price.amount, price.currency, { unitPrice: true })
    : null;
  const struckAmount = strikethroughAmount(price, originalPrice);
  const onSale = struckAmount !== null;
  const strikethroughPrice =
    price && struckAmount
      ? formatMoney(struckAmount, price.currency, { unitPrice: true })
      : null;

  const sku = selectedVariant?.sku ?? product.default_variant?.sku;

  // Purchasability
  const isPurchasable = hasVariants
    ? (selectedVariant?.purchasable ?? false)
    : (product.purchasable ?? false);

  const inStock = hasVariants
    ? (selectedVariant?.in_stock ?? false)
    : (product.in_stock ?? false);

  const handleAddToCart = async () => {
    const variantId =
      selectedVariant?.id ||
      product.default_variant?.id ||
      product.default_variant_id;
    if (!variantId) {
      throw new Error("No variant selected");
    }

    setLoading(true);
    const added = await addItem(
      variantId,
      quantity,
      product.gift_card ? recipientFromDraft(recipientDraft) : undefined,
    );
    setLoading(false);
    // A second card is usually for someone else, so the form starts over. A
    // failed add keeps what the shopper typed.
    if (added) setRecipientDraft(EMPTY_RECIPIENT_DRAFT);
    trackAddToCart(product, selectedVariant, quantity, currency);
    // Klaviyo flows act on this event, so a failed add sends nothing.
    if (added)
      trackKlaviyoAddedToCart(product, selectedVariant, quantity, basePath);
  };

  return (
    <div className="container mx-auto px-4 sm:px-6 lg:px-8  py-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
        {/* Media Gallery */}
        <div>
          <MediaGallery
            images={galleryImages}
            productName={product.name}
            activeIndex={variantImageIndex}
          />
        </div>

        {/* Product Info */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900">{product.name}</h1>
          {seller && (
            <p className="mt-1 text-sm text-gray-600">
              {ts.rich("soldBy", {
                name: seller.name,
                link: (chunks) => (
                  <Link
                    href={`${basePath}/sellers/${seller.slug}`}
                    className="font-medium text-gray-900 underline-offset-4 hover:underline"
                  >
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          )}

          {/* Price */}
          <div className="mt-4 flex items-center gap-4">
            {displayPrice ? (
              <span className="text-3xl font-bold text-gray-900">
                {displayPrice}
              </span>
            ) : (
              <HiddenPricePrompt className="inline-flex items-center gap-1.5 text-base font-medium text-slate-600 underline underline-offset-4 hover:text-slate-900" />
            )}
            {onSale && strikethroughPrice && (
              <>
                <span className="text-xl text-gray-500 line-through">
                  {strikethroughPrice}
                </span>
                <span className="bg-red-100 text-red-800 text-sm font-medium px-2.5 py-0.5 rounded">
                  {t("sale")}
                </span>
              </>
            )}
          </div>

          {/* Stock Status — stock with no price cannot be bought, so it reads as out of stock like the button; a guest who must sign in to see prices gets no button, so stock alone decides */}
          <div className="mt-4">
            {inStock && (isPurchasable || pricesHidden) ? (
              <span className="inline-flex items-center gap-1.5 text-green-600">
                <CircleCheckBig className="w-5 h-5" />
                {t("inStock")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-red-600">
                <CircleX className="w-5 h-5" />
                {t("outOfStock")}
              </span>
            )}
          </div>

          {/* Variant Picker */}
          {hasVariants && optionTypes.length > 0 && (
            <div className="mt-8">
              <VariantPicker
                variants={variants}
                optionTypes={optionTypes}
                selectedVariant={selectedVariant}
                onVariantChange={setSelectedVariant}
              />
            </div>
          )}

          {product.gift_card && !pricesHidden && (
            <div className="mt-8">
              <GiftCardRecipientFields
                draft={recipientDraft}
                onChange={setRecipientDraft}
              />
            </div>
          )}

          {/* Quantity & Add to Cart */}
          <div className="mt-8">
            {pricesHidden ? (
              // Guest on a prices-hidden channel: no pricing, no ordering —
              // route them through the wholesale sign-in first.
              <Button asChild size="lg">
                <Link href={hiddenPricing.signInHref}>
                  {tw("hiddenPrice.signInToOrder")}
                </Link>
              </Button>
            ) : (
              <div className="flex gap-4">
                <QuantityPickerField
                  quantity={quantity}
                  onQuantityChange={setQuantity}
                  size="lg"
                />

                {/* Add to Cart Button */}
                <Button
                  size="lg"
                  onClick={handleAddToCart}
                  disabled={loading || !isPurchasable || !recipientReady}
                >
                  {loading ? (
                    <>
                      <Loader2 className="animate-spin h-5 w-5" />
                      {t("adding")}
                    </>
                  ) : isPurchasable ? (
                    <>
                      <ShoppingBag className="w-5 h-5" />
                      {t("addToCart")}
                    </>
                  ) : (
                    t("outOfStock")
                  )}
                </Button>
              </div>
            )}
          </div>

          {/* Description */}
          {product.description_html && (
            <div className="mt-10 border-t pt-8">
              <h2 className="text-lg font-medium text-gray-900 mb-4">
                {t("description")}
              </h2>
              {/* Description is admin-authored HTML from the Spree CMS backend (trusted source) */}
              <div
                className="text-gray-600 prose prose-sm max-w-none"
                dangerouslySetInnerHTML={{
                  __html: product.description_html,
                }}
              />
            </div>
          )}

          {/* Custom Fields */}
          <ProductCustomFields customFields={product.custom_fields} />

          {/* Product Details */}
          <div className="mt-8 border-t pt-8">
            <h2 className="text-lg font-medium text-gray-900 mb-4">
              {t("details")}
            </h2>
            <dl className="space-y-3">
              {sku && (
                <div className="flex">
                  <dt className="w-32 text-gray-500 text-sm">{t("sku")}</dt>
                  <dd className="text-gray-900 text-sm">{sku}</dd>
                </div>
              )}
              {selectedVariant?.options_text && (
                <div className="flex">
                  <dt className="w-32 text-gray-500 text-sm">{t("options")}</dt>
                  <dd className="text-gray-900 text-sm">
                    {selectedVariant.options_text}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
