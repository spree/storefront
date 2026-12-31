"use client";

import type { Product, Seller, Variant } from "@spree/sdk";
import { useTranslations } from "next-intl";
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { QuantityPickerField } from "@/components/cart/QuantityPickerField";
import { QuantityRuleNote } from "@/components/cart/QuantityRuleNote";
import {
  EMPTY_RECIPIENT_DRAFT,
  GiftCardRecipientFields,
  isRecipientDraftComplete,
  recipientFromDraft,
} from "@/components/gift-cards/GiftCardRecipientFields";
import { IntentLink } from "@/components/navigation/IntentLink";
import { HiddenPriceNotice } from "@/components/products/HiddenPriceNotice";
import { HiddenPricePrompt } from "@/components/products/HiddenPricePrompt";
import { MediaGallery } from "@/components/products/MediaGallery";
import { PriceBreakTable } from "@/components/products/PriceBreakTable";
import { ProductCustomFields } from "@/components/products/ProductCustomFields";
import { VariantPicker } from "@/components/products/VariantPicker";
import { Button } from "@/components/ui/button";
import { ChevronRight } from "@/components/ui/icons";
import { WishlistButton } from "@/components/wishlist/WishlistButton";
import { useCart } from "@/contexts/CartContext";
import { useStore } from "@/contexts/StoreContext";
import { useFormatMoney } from "@/hooks/useFormatMoney";
import type { QuantityCorrection } from "@/hooks/useQuantityInput";
import { track } from "@/lib/analytics";
import { orderableBreaks } from "@/lib/price-breaks";
import {
  isRestricted,
  quantityAtLeast,
  quantityInCart,
  quantityRule,
} from "@/lib/quantity-rules";
import { cn } from "@/lib/utils";
import { initialVariant, strikethroughAmount } from "@/lib/utils/price";
import {
  keepProductCardContext,
  type ProductCardContext,
  takeProductCardContext,
} from "@/lib/utils/product-card-context";
import { CategoryRelatedProducts } from "./CategoryRelatedProducts";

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
  /** The company the price breaks are for; null when it is not known. */
  priceBreaksCompanyId?: string | null;
  /** The breadcrumb trail, rendered above the gallery. */
  breadcrumbs?: ReactNode;
  /** Products from the same category, rendered below the details. */
  relatedProducts?: ReactNode;
  /**
   * Breadcrumb trails for the product's other categories, by category id.
   * When the product card the shopper came from was listed in one of them,
   * the page shows that trail, and related products from that category, in
   * place of the defaults.
   */
  categoryBreadcrumbs?: Record<string, ReactNode>;
}

export function ProductDetails({
  product,
  basePath,
  seller,
  initialVariantId,
  priceBreaksCompanyId = null,
  breadcrumbs,
  relatedProducts,
  categoryBreadcrumbs,
}: ProductDetailsProps) {
  const { addItem, cart, cartKnown } = useCart();
  const { currency } = useStore();
  const t = useTranslations("products");
  const ts = useTranslations("sellers");
  const formatMoney = useFormatMoney();
  // Prices are null on purpose, and ordering waits until they show.
  const pricingAccess = product.pricing_access;
  const pricesHidden = Boolean(pricingAccess);

  const variants = (product.variants || []).filter(Boolean);

  const hasVariants = variants.length > 0;
  // An option type no variant has a value for, such as a Color assigned to a
  // product sold in one color, offers nothing to pick: leave it out.
  const optionTypes = (product.option_types || []).filter((optionType) =>
    variants.some((variant) =>
      variant.option_values.some(
        (optionValue) => optionValue.option_type_id === optionType.id,
      ),
    ),
  );

  const [selectedVariantId, setSelectedVariantId] = useState(
    () => initialVariant(product, initialVariantId)?.id ?? null,
  );
  // What the product card handed over (see product-card-context.ts): its
  // variant, and the category it was listed in when it is another of the
  // product's categories. Then the variant the shopper picks here.
  const [cardContext, setCardContext] = useState<ProductCardContext | null>(
    null,
  );
  const contextVariantId = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: read once per product; a cart change hands over a new product object for the same product
  useLayoutEffect(() => {
    // Session storage and history state exist only in the browser, so this
    // runs after hydration; a layout effect applies it before the first paint.
    const context = takeProductCardContext({
      productId: product.id,
      variantIds: variants.map((variant) => variant.id),
      categoryIds: Object.keys(categoryBreadcrumbs ?? {}),
    });
    // Next.js can bring back a page it kept from an earlier visit, with that
    // visit's state; without a context this visit opens on the default.
    contextVariantId.current = context?.variantId ?? null;
    setCardContext(context);
    setSelectedVariantId(
      initialVariant(product, context?.variantId ?? initialVariantId)?.id ??
        null,
    );
  }, [product.id]);
  // After every render: a router refresh replaces the history entry's state.
  useEffect(() => {
    if (cardContext) keepProductCardContext(cardContext);
  });
  const contextCategoryId =
    cardContext?.categoryId && categoryBreadcrumbs?.[cardContext.categoryId]
      ? cardContext.categoryId
      : null;
  const shownBreadcrumbs = contextCategoryId
    ? categoryBreadcrumbs?.[contextCategoryId]
    : breadcrumbs;
  const shownRelatedProducts = contextCategoryId ? (
    <CategoryRelatedProducts
      basePath={basePath}
      categoryId={contextCategoryId}
      productId={product.id}
    />
  ) : (
    relatedProducts
  );

  // Read from the product at hand: a cart change or a sign-in brings it again,
  // with other prices and quantity rules.
  const selectedVariant: Variant | null =
    selectedVariantId === null
      ? null
      : initialVariant(product, selectedVariantId);

  // Null until the shopper sets one: until then it is the lowest quantity of
  // whichever variant is selected.
  const [chosenQuantity, setChosenQuantity] = useState<number | null>(null);
  const [correction, setCorrection] = useState<QuantityCorrection | null>(null);
  const quantityNoteId = useId();
  const rule = quantityRule(selectedVariant ?? product.default_variant);
  const alreadyInCart = quantityInCart(
    cart?.items,
    selectedVariant?.id ?? product.default_variant_id,
  );
  // Another variant, or what the cart now holds, can rule out the quantity
  // chosen before; the next one up takes its place.
  const quantity = quantityAtLeast(rule, chosenQuantity ?? 1, alreadyInCart);
  // A cart for another company, such as a division, is charged other prices, so
  // the breaks would promise what it doesn't get. They wait until it is known.
  const cartCompanyId = cart?.company_id ?? null;
  const priceBreaks =
    cartKnown &&
    (cartCompanyId === null || cartCompanyId === priceBreaksCompanyId)
      ? orderableBreaks(
          (selectedVariant ?? product.default_variant)?.price_breaks,
          rule,
        )
      : [];
  // A break counts one line. Adding joins the variant's line, except for a gift
  // card, which gets a line for each recipient.
  const alreadyOnLine = product.gift_card
    ? 0
    : (cart?.items.find(
        (item) =>
          item.variant_id ===
          (selectedVariant?.id ?? product.default_variant_id),
      )?.quantity ?? 0);
  const [loading, setLoading] = useState(false);
  const [recipientDraft, setRecipientDraft] = useState(EMPTY_RECIPIENT_DRAFT);
  const recipientReady =
    !product.gift_card || isRecipientDraftComplete(recipientDraft);

  const trackView = useEffectEvent(() => {
    // A `?variant=` link or a product card showing another variant reports
    // the one on screen; a plain product view keeps reporting the product.
    // The card's variant is read from the ref: this runs before the render
    // that shows it.
    const shown = contextVariantId.current
      ? initialVariant(product, contextVariantId.current)
      : initialVariantId
        ? selectedVariant
        : null;
    const viewed =
      shown && shown.id !== product.default_variant_id ? shown : null;
    track({
      type: "product_viewed",
      product,
      variant: viewed,
      currency,
      basePath,
    });
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: a cart change hands over a new product object for the same product, which is not a new view
  useEffect(() => {
    trackView();
  }, [product.id]);

  const galleryImages = product.media || [];

  const variantImageIndex = (() => {
    if (!selectedVariant) return null;
    const index = galleryImages.findIndex((m) =>
      m.variant_ids.includes(selectedVariant.id),
    );
    return index >= 0 ? index : null;
  })();

  // The description reads as plain text; the details disclosure starts open
  // so the SKU and chosen options are in view.
  const [detailsExpanded, setDetailsExpanded] = useState(true);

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
    // A failed add keeps what the shopper typed and reports nothing.
    if (!added) return;
    // A second card is usually for someone else, so the form starts over.
    setRecipientDraft(EMPTY_RECIPIENT_DRAFT);
    track({
      type: "product_added_to_cart",
      product,
      variant: selectedVariant,
      quantity,
      currency,
      basePath,
    });
  };

  const detailsEmpty =
    !sku &&
    !selectedVariant?.options_text &&
    (product.custom_fields?.length ?? 0) === 0;

  // The chosen variant in words, such as "Black / M", beside the price.
  const variantDescription = selectedVariant?.option_values?.length
    ? selectedVariant.option_values.map((value) => value.label).join(" / ")
    : null;
  const wishlistVariantId =
    selectedVariant?.id ||
    product.default_variant?.id ||
    product.default_variant_id;
  const available = inStock && (isPurchasable || pricesHidden);

  return (
    <article className="w-full px-5 pt-4 pb-16 md:px-8 md:pt-8 md:pb-24">
      <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-2 xl:gap-x-20">
        <div className="-mx-5 min-w-0 md:mx-0">
          <MediaGallery
            images={galleryImages}
            productName={product.name}
            activeIndex={variantImageIndex}
            overlay={
              onSale && strikethroughPrice ? (
                <span className="rounded-full bg-background px-3 py-1 text-sm font-normal whitespace-nowrap text-foreground">
                  {t("sale")}
                </span>
              ) : null
            }
          />
        </div>

        <section className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          {shownBreadcrumbs ? (
            <div className="pb-6 md:pb-8">{shownBreadcrumbs}</div>
          ) : null}

          <div className="flex items-start justify-between gap-4">
            <h1 className="min-w-0 text-display text-foreground wrap-anywhere">
              {product.name}
            </h1>
            {wishlistVariantId && (
              <WishlistButton
                productId={product.id}
                variantId={wishlistVariantId}
                productName={product.name}
                className="mt-1 size-12 shrink-0 items-center justify-center rounded-full bg-muted transition-colors hover:bg-border md:mt-3"
              />
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 text-2xl font-light tracking-tight md:mt-6">
            <p className="min-w-0 text-foreground wrap-anywhere">
              {variantDescription}
            </p>
            <p className="flex max-w-full min-w-0 flex-wrap items-baseline justify-end gap-x-3 gap-y-1 text-right text-foreground wrap-anywhere">
              {displayPrice ? (
                <span>{displayPrice}</span>
              ) : (
                <HiddenPricePrompt
                  access={pricingAccess}
                  className="inline-flex items-center justify-end gap-1.5 text-body font-light text-foreground underline decoration-1 underline-offset-4 transition-colors hover:text-muted-foreground"
                />
              )}
              {onSale && strikethroughPrice && (
                <span className="text-lg text-muted-foreground line-through">
                  {strikethroughPrice}
                </span>
              )}
            </p>
          </div>

          <PriceBreakTable
            breaks={priceBreaks}
            quantity={quantity}
            alreadyOnLine={alreadyOnLine}
            className="mt-4"
          />

          {seller && (
            <p className="mt-3 text-sm text-muted-foreground">
              {ts.rich("soldBy", {
                name: seller.name,
                link: (chunks) => (
                  <IntentLink
                    href={`${basePath}/sellers/${seller.slug}`}
                    className="text-foreground underline decoration-1 underline-offset-4 transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground"
                  >
                    {chunks}
                  </IntentLink>
                ),
              })}
            </p>
          )}

          {hasVariants && optionTypes.length > 0 && (
            <div className="mt-8 md:mt-10">
              <VariantPicker
                variants={variants}
                optionTypes={optionTypes}
                selectedVariant={selectedVariant}
                onVariantChange={(variant) => {
                  setSelectedVariantId(variant?.id ?? null);
                  setCardContext((context) => ({
                    productId: product.id,
                    variantId: variant?.id ?? null,
                    categoryId: context?.categoryId ?? null,
                  }));
                  setCorrection(null);
                }}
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

          <div
            className={cn(
              hasVariants && optionTypes.length > 0 ? "mt-3" : "mt-8 md:mt-10",
            )}
          >
            {pricingAccess ? (
              <HiddenPriceNotice access={pricingAccess} />
            ) : (
              <>
                <div className="flex gap-3">
                  <QuantityPickerField
                    quantity={quantity}
                    onQuantityChange={setChosenQuantity}
                    rule={rule}
                    alreadyInCart={alreadyInCart}
                    onCorrection={setCorrection}
                    describedBy={
                      isRestricted(rule) ? quantityNoteId : undefined
                    }
                    size="lg"
                    className="h-14"
                  />

                  <Button
                    size="lg"
                    className="h-14 min-w-0 flex-1"
                    onClick={handleAddToCart}
                    disabled={loading || !isPurchasable || !recipientReady}
                  >
                    {loading
                      ? t("adding")
                      : isPurchasable
                        ? t("addToCart")
                        : t("outOfStock")}
                  </Button>
                </div>
                <QuantityRuleNote
                  id={quantityNoteId}
                  rule={rule}
                  quantity={quantity}
                  alreadyInCart={alreadyInCart}
                  correction={correction}
                  className="mt-3"
                />
              </>
            )}
          </div>

          {/* Stock status — stock with no price cannot be bought, so it reads as out of stock like the button; a shopper prices are hidden from gets no button, so stock alone decides */}
          <p className="mt-4 flex items-center justify-end gap-2 text-sm text-foreground">
            <span
              aria-hidden="true"
              className={cn(
                "size-2 rounded-full",
                available ? "bg-emerald-600" : "bg-destructive",
              )}
            />
            {available ? t("inStock") : t("outOfStock")}
          </p>

          {product.description_html && (
            <div className="mt-10 md:mt-12">
              <h2 className="sr-only">{t("description")}</h2>
              {/* Description is admin-authored HTML from the Spree CMS backend (trusted source) */}
              <div
                className="prose prose-neutral max-w-none text-body font-light text-foreground md:text-lg md:leading-snug prose-headings:font-light prose-headings:text-foreground prose-a:text-foreground prose-strong:font-normal prose-strong:text-foreground"
                dangerouslySetInnerHTML={{
                  __html: product.description_html,
                }}
              />
            </div>
          )}

          <div className="mt-10 border-y border-border md:mt-12">
            <DisclosurePanel
              expanded={detailsExpanded}
              id="product-detail-details"
              label={t("details")}
              onToggle={() => setDetailsExpanded((current) => !current)}
            >
              {detailsEmpty ? (
                <p className="text-body text-muted-foreground">
                  {t("noAdditionalDetails")}
                </p>
              ) : (
                <dl className="divide-y divide-border">
                  {sku && (
                    <div className="grid grid-cols-2 items-start gap-x-6 py-3">
                      <dt className="text-body text-muted-foreground">
                        {t("sku")}
                      </dt>
                      <dd className="min-w-0 text-right text-body text-foreground wrap-anywhere">
                        {sku}
                      </dd>
                    </div>
                  )}
                  {selectedVariant?.options_text && (
                    <div className="grid grid-cols-2 items-start gap-x-6 py-3">
                      <dt className="text-body text-muted-foreground">
                        {t("options")}
                      </dt>
                      <dd className="min-w-0 text-right text-body text-foreground wrap-anywhere">
                        {selectedVariant.options_text}
                      </dd>
                    </div>
                  )}
                  <ProductCustomFields customFields={product.custom_fields} />
                </dl>
              )}
            </DisclosurePanel>
          </div>
        </section>
      </div>

      {shownRelatedProducts}
    </article>
  );
}

function DisclosurePanel({
  children,
  expanded,
  id,
  label,
  onToggle,
}: {
  children: ReactNode;
  expanded: boolean;
  id: string;
  label: string;
  onToggle: () => void;
}) {
  return (
    <div>
      <h2>
        <button
          aria-controls={id}
          aria-expanded={expanded}
          className="flex w-full cursor-pointer items-center justify-between gap-4 py-5 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground"
          onClick={onToggle}
          type="button"
        >
          <span className="text-xl font-light tracking-tight text-foreground">
            {label}
          </span>
          <ChevronRight
            aria-hidden="true"
            className={cn(
              "size-5 shrink-0 text-foreground transition-transform duration-200 motion-reduce:transition-none",
              expanded && "rotate-90",
            )}
          />
        </button>
      </h2>
      {expanded ? (
        <div className="pb-6" id={id}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
