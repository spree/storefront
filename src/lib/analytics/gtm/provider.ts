import { sendGTMEvent } from "@next/third-parties/google";
import type {
  Cart,
  LineItem,
  Order,
  OrderGroup,
  Product,
  Variant,
} from "@spree/sdk";
import type { CommerceEvent } from "../events";
import type { AnalyticsProvider } from "../types";
import { forgetRefusedByGoogle, updateGoogleConsent } from "./consent";
import { PURCHASE_KEY_PREFIX } from "./storage";

interface GA4Item {
  item_id: string;
  item_name: string;
  item_variant?: string;
  price?: number;
  quantity?: number;
  index?: number;
  item_list_id?: string;
  item_list_name?: string;
  item_category?: string;
  discount?: number;
  coupon?: string;
}

interface ItemMappingOptions {
  index?: number;
  listId?: string;
  listName?: string;
  variant?: Variant | null;
}

function safeParseFloat(value: string | undefined | null): number {
  const parsed = parseFloat(value as string);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mapProductToGA4Item(
  product: Product,
  options: ItemMappingOptions = {},
): GA4Item {
  const { index, listId, listName, variant } = options;

  const price = variant?.price ?? product.price;
  const originalPrice = variant?.original_price ?? product.original_price;

  const currentAmount =
    price?.amount != null ? parseFloat(price.amount) : undefined;
  const originalAmount =
    originalPrice?.amount != null
      ? parseFloat(originalPrice.amount)
      : undefined;

  let discount: number | undefined;
  if (
    currentAmount != null &&
    originalAmount != null &&
    originalAmount > currentAmount
  ) {
    discount = originalAmount - currentAmount;
  }

  const item: GA4Item = {
    item_id: variant?.id || product.default_variant_id || product.id,
    item_name: product.name,
    price: currentAmount,
  };

  if (variant?.options_text) {
    item.item_variant = variant.options_text;
  }
  if (variant?.sku) {
    item.item_id = variant.sku;
  }
  if (discount != null && discount > 0) {
    item.discount = discount;
  }
  if (index != null) {
    item.index = index;
  }
  if (listId) {
    item.item_list_id = listId;
  }
  if (listName) {
    item.item_list_name = listName;
  }
  if (product.categories && product.categories.length > 0) {
    item.item_category = product.categories[0].name;
  }

  return item;
}

function mapLineItemToGA4Item(
  lineItem: LineItem,
  options: { index?: number; listId?: string; listName?: string } = {},
): GA4Item {
  const item: GA4Item = {
    item_id: lineItem.id,
    item_name: lineItem.name,
    price: safeParseFloat(lineItem.price),
    quantity: lineItem.quantity,
  };

  if (lineItem.options_text) {
    item.item_variant = lineItem.options_text;
  }
  if (options.index != null) {
    item.index = options.index;
  }
  if (options.listId) {
    item.item_list_id = options.listId;
  }
  if (options.listName) {
    item.item_list_name = options.listName;
  }

  const discountTotal = safeParseFloat(lineItem.discount_total);
  if (discountTotal < 0) {
    const quantity = Math.max(lineItem.quantity ?? 1, 1);
    item.discount = Math.abs(discountTotal) / quantity;
  }

  return item;
}

function pushEcommerceEvent(
  eventName: string,
  ecommerceData: Record<string, unknown>,
): void {
  sendGTMEvent({ ecommerce: null });
  sendGTMEvent({ event: eventName, ecommerce: ecommerceData });
}

let lastViewItemListKey: string | null = null;

function viewItemList({
  products,
  listId,
  listName,
  currency,
}: CommerceEvent<"product_list_viewed">): void {
  if (products.length === 0) return;

  const key = `${listId}:${products.map((p) => p.id).join(",")}`;
  if (lastViewItemListKey === key) return;
  lastViewItemListKey = key;

  pushEcommerceEvent("view_item_list", {
    item_list_id: listId,
    item_list_name: listName,
    currency,
    items: products.map((product, index) =>
      mapProductToGA4Item(product, { index, listId, listName }),
    ),
  });
}

function selectItem({
  product,
  variant,
  listId,
  listName,
  index,
  currency,
}: CommerceEvent<"product_selected">): void {
  pushEcommerceEvent("select_item", {
    item_list_id: listId,
    item_list_name: listName,
    currency,
    items: [mapProductToGA4Item(product, { index, listId, listName, variant })],
  });
}

function viewItem({
  product,
  variant,
  currency,
}: CommerceEvent<"product_viewed">): void {
  const item = mapProductToGA4Item(product, { variant });
  pushEcommerceEvent("view_item", {
    currency,
    value: item.price ?? 0,
    items: [item],
  });
}

const SEARCH_LIST_NAMES = {
  "quick-search": "Quick Search",
  "search-results": "Search Results",
};

let lastSearchResultsKey: string | null = null;

/** Quick search reports every answer; the results page each distinct one. */
function viewSearchResults({
  products,
  searchTerm,
  source,
  currency,
}: CommerceEvent<"search_performed">): void {
  if (source === "search-results") {
    if (products.length === 0) return;

    const key = `${searchTerm}:${products.map((p) => p.id).join(",")}`;
    if (lastSearchResultsKey === key) return;
    lastSearchResultsKey = key;
  }

  pushEcommerceEvent("view_search_results", {
    search_term: searchTerm,
    currency,
    items: products.map((product, index) =>
      mapProductToGA4Item(product, {
        index,
        listId: source,
        listName: SEARCH_LIST_NAMES[source],
      }),
    ),
  });
}

function addToCart({
  product,
  variant,
  quantity,
  currency,
}: CommerceEvent<"product_added_to_cart">): void {
  const item = mapProductToGA4Item(product, { variant });
  item.quantity = quantity;
  pushEcommerceEvent("add_to_cart", {
    currency,
    value: (item.price ?? 0) * quantity,
    items: [item],
  });
}

function removeFromCart({
  lineItem,
  currency,
}: CommerceEvent<"product_removed_from_cart">): void {
  pushEcommerceEvent("remove_from_cart", {
    currency,
    value: safeParseFloat(lineItem.total),
    items: [mapLineItemToGA4Item(lineItem)],
  });
}

function viewCart({ cart }: CommerceEvent<"cart_viewed">): void {
  pushEcommerceEvent("view_cart", {
    currency: cart.currency,
    value: safeParseFloat(cart.item_total),
    items:
      cart.items?.map((item, index) => mapLineItemToGA4Item(item, { index })) ??
      [],
  });
}

function buildOrderEcommercePayload(
  order: Cart | Order | OrderGroup,
  extras?: Record<string, unknown>,
): Record<string, unknown> {
  // A marketplace checkout that reached several sellers is one purchase made
  // of several orders: report it once, with every order's items.
  const orders = "orders" in order ? order.orders : [order];
  const coupon = orders
    .flatMap((o) => o.discounts ?? [])
    .find((d) => d.code)?.code;
  return {
    currency: order.currency,
    value: safeParseFloat(order.total),
    ...(coupon && { coupon }),
    ...extras,
    items: orders
      .flatMap((o) => o.items ?? [])
      .map((item, index) => mapLineItemToGA4Item(item, { index })),
  };
}

function beginCheckout({ cart }: CommerceEvent<"checkout_started">): void {
  pushEcommerceEvent("begin_checkout", buildOrderEcommercePayload(cart));
}

function addShippingInfo({
  cart,
  deliveryMethod,
}: CommerceEvent<"delivery_chosen">): void {
  pushEcommerceEvent(
    "add_shipping_info",
    buildOrderEcommercePayload(cart, {
      ...(deliveryMethod && { shipping_tier: deliveryMethod }),
    }),
  );
}

function addPaymentInfo({
  cart,
  paymentType,
}: CommerceEvent<"payment_chosen">): void {
  pushEcommerceEvent(
    "add_payment_info",
    buildOrderEcommercePayload(cart, {
      ...(paymentType && { payment_type: paymentType }),
    }),
  );
}

function purchase({ order }: CommerceEvent<"order_completed">): void {
  const key = `${PURCHASE_KEY_PREFIX}${order.number}`;
  try {
    if (typeof window !== "undefined" && localStorage.getItem(key)) {
      return;
    }
  } catch {
    // Storage unavailable (private browsing, quota exceeded) — proceed without dedup
  }

  pushEcommerceEvent(
    "purchase",
    buildOrderEcommercePayload(order, {
      transaction_id: order.number,
      tax: safeParseFloat(order.tax_total),
      shipping: safeParseFloat(order.delivery_total),
    }),
  );

  try {
    if (typeof window !== "undefined") {
      localStorage.setItem(key, "1");
    }
  } catch {
    // Storage unavailable — dedup won't persist but purchase event was sent
  }
}

/** Sends GA4 ecommerce events to the dataLayer of Google Tag Manager. */
export const gtm: AnalyticsProvider = {
  id: "gtm",
  consent: "analytics",
  // Consent Mode's ad settings follow it, for the container's advertising tags.
  alsoAsks: ["marketing"],
  handlers: {
    product_list_viewed: viewItemList,
    product_selected: selectItem,
    product_viewed: viewItem,
    search_performed: viewSearchResults,
    product_added_to_cart: addToCart,
    product_removed_from_cart: removeFromCart,
    cart_viewed: viewCart,
    checkout_started: beginCheckout,
    delivery_chosen: addShippingInfo,
    payment_chosen: addPaymentInfo,
    order_completed: purchase,
  },
  applyConsent: updateGoogleConsent,
  forgetRefused: forgetRefusedByGoogle,
};
