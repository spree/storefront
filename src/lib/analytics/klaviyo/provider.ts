import type { LineItem, Product, Variant } from "@spree/sdk";
import { lineItemAmount } from "@/lib/utils/price";
import type { CommerceEvent } from "../events";
import type { AnalyticsProvider } from "../types";
import {
  emptyOnsiteQueue,
  installOnsiteQueue,
  type KlaviyoOnsite,
  onsiteScript,
} from "./onsite";
import {
  dropKlaviyoBacklog,
  dropKlaviyoIdentity,
  forgetKlaviyo,
  reloadOnKlaviyoSignOut,
} from "./sign-out";

/**
 * Klaviyo's onsite events, sent through the script KlaviyoScript loads when
 * KLAVIYO_COMPANY_ID is set. The server sends what only it knows (profiles,
 * orders, refunds); the browser sends browsing events and Started Checkout,
 * and identifies the shopper so their anonymous history joins their profile.
 *
 * The queue is ready as soon as the shopper allows marketing, so calls made
 * before Klaviyo's script arrives wait in it.
 */

type KlaviyoItem = {
  ProductID: string;
  SKU?: string;
  ProductName: string;
  Quantity?: number;
  ItemPrice?: number;
  RowTotal?: number;
  ProductURL: string;
  ImageURL?: string;
  Categories?: string[];
};

function toNumber(value: string | null | undefined): number | undefined {
  if (value == null) return undefined;
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

// Only called inside `send`, so the window is there.
function storefrontUrl(basePath: string, path: string): string {
  return `${window.location.origin}${basePath}${path}`;
}

function send(call: (onsite: KlaviyoOnsite) => unknown): void {
  const onsite = onsiteScript();
  if (onsite) call(onsite);
}

function productPrice(product: Product, variant?: Variant | null) {
  return (variant?.price ?? product.price)?.amount ?? null;
}

function mapProductToKlaviyoItem(
  product: Product,
  basePath: string,
  variant?: Variant | null,
): KlaviyoItem {
  return {
    ProductID: product.id,
    SKU: variant?.sku ?? product.default_variant?.sku ?? undefined,
    ProductName: product.name,
    ItemPrice: toNumber(productPrice(product, variant)),
    ProductURL: storefrontUrl(basePath, `/products/${product.slug}`),
    ImageURL: product.thumbnail_url ?? undefined,
    Categories: product.categories?.map((category) => category.name) ?? [],
  };
}

function mapLineItemToKlaviyoItem(
  lineItem: LineItem,
  basePath: string,
): KlaviyoItem {
  return {
    // A line item carries no product id in the Store API.
    ProductID: lineItem.variant_id,
    ProductName: lineItem.name,
    Quantity: lineItem.quantity,
    ItemPrice: toNumber(lineItem.price),
    RowTotal: toNumber(lineItemAmount(lineItem)),
    ProductURL: storefrontUrl(basePath, `/products/${lineItem.slug}`),
    ImageURL: lineItem.thumbnail_url ?? undefined,
  };
}

/** Joins this browser's history to the profile the server writes. */
function identify({ email }: CommerceEvent<"customer_identified">): void {
  if (!email) return;
  send((onsite) => onsite.identify({ email }));
}

function viewedProduct({
  product,
  variant,
  basePath,
}: CommerceEvent<"product_viewed">): void {
  send((onsite) =>
    onsite.track(
      "Viewed Product",
      mapProductToKlaviyoItem(product, basePath, variant),
    ),
  );
}

function addedToCart({
  product,
  variant,
  quantity,
  basePath,
}: CommerceEvent<"product_added_to_cart">): void {
  send((onsite) => {
    const item = mapProductToKlaviyoItem(product, basePath, variant);
    const price = productPrice(product, variant);

    return onsite.track("Added to Cart", {
      ...item,
      Quantity: quantity,
      $value: toNumber(lineItemAmount({ price, quantity })) ?? 0,
      AddedItemProductName: item.ProductName,
      AddedItemQuantity: quantity,
    });
  });
}

/**
 * Klaviyo's abandoned-checkout trigger. The event id carries the time so a
 * shopper who returns to checkout later starts a new one.
 */
function startedCheckout({
  cart,
  basePath,
}: CommerceEvent<"checkout_email_provided">): void {
  send((onsite) => {
    const items = (cart.items ?? []).map((lineItem) =>
      mapLineItemToKlaviyoItem(lineItem, basePath),
    );

    return onsite.track("Started Checkout", {
      $event_id: `${cart.id}_${Math.floor(Date.now() / 1000)}`,
      $value: toNumber(cart.total) ?? 0,
      ItemNames: items.map((item) => item.ProductName),
      Items: items,
      CheckoutURL: storefrontUrl(basePath, "/cart"),
    });
  });
}

export const klaviyo: AnalyticsProvider = {
  id: "klaviyo",
  consent: "marketing",
  handlers: {
    product_viewed: viewedProduct,
    product_added_to_cart: addedToCart,
    // Not `checkout_started`: the flow needs a shopper it can write to.
    checkout_email_provided: startedCheckout,
    customer_identified: identify,
  },
  applyConsent: ({ marketing }) => {
    if (marketing) installOnsiteQueue();
    else emptyOnsiteQueue();
  },
  forgetRefused: async ({ marketing }) => {
    if (marketing) return;
    dropKlaviyoBacklog();
    await dropKlaviyoIdentity();
  },
  forgetCustomer: forgetKlaviyo,
  reloadOnSignOutElsewhere: reloadOnKlaviyoSignOut,
};
