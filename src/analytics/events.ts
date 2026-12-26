import type {
  Cart,
  CurrencyCode,
  LineItem,
  Order,
  OrderGroup,
  Product,
  Variant,
} from "@spree/sdk";

interface ProductAdd {
  product: Product;
  variant: Variant | null;
  quantity: number;
  currency: CurrencyCode;
  basePath: string;
}

/**
 * What a shopper can do, named after GA4's ecommerce events. An event carries
 * Spree objects and the context around them; each provider maps those to its
 * vendor's format.
 */
interface CommerceEventData {
  /** GA4 `view_item_list`. */
  product_list_viewed: {
    products: Product[];
    listId: string;
    listName: string;
    currency: CurrencyCode;
  };
  /** GA4 `select_item`. */
  product_selected: {
    product: Product;
    listId: string;
    listName: string;
    index: number;
    currency: CurrencyCode;
  };
  /** GA4 `view_item`. `variant` is set when a link opened another variant. */
  product_viewed: {
    product: Product;
    variant: Variant | null;
    currency: CurrencyCode;
    basePath: string;
  };
  /** GA4 `view_search_results`, from the search box or the results page. */
  search_performed: {
    products: Product[];
    searchTerm: string;
    source: "quick-search" | "search-results";
    currency: CurrencyCode;
  };
  /** GA4 `add_to_cart`. The item is in the cart. */
  product_added_to_cart: ProductAdd;
  /** The shopper pressed Add to cart, but the item did not reach the cart. */
  product_add_to_cart_failed: ProductAdd;
  /** GA4 `remove_from_cart`. */
  product_removed_from_cart: { lineItem: LineItem; currency: CurrencyCode };
  /** GA4 `view_cart`. */
  cart_viewed: { cart: Cart };
  /** GA4 `begin_checkout`. The cart may not have an email yet. */
  checkout_started: { cart: Cart };
  /**
   * Checkout knows the shopper's email for the first time: at once when the
   * cart already had one, otherwise when the first one is saved.
   */
  checkout_email_provided: { cart: Cart; basePath: string };
  /** GA4 `add_shipping_info`. */
  delivery_chosen: { cart: Cart; deliveryMethod?: string };
  /** GA4 `add_payment_info`. */
  payment_chosen: { cart: Cart; paymentType?: string };
  /** GA4 `purchase`. A checkout split between sellers is one order group. */
  order_completed: { order: Order | OrderGroup };
  /** Signing in, signing up or saving an email at checkout names the shopper. */
  customer_identified: { email: string };
}

export type CommerceEventType = keyof CommerceEventData;

/** One event, or the union of all of them without a type argument. */
export type CommerceEvent<Type extends CommerceEventType = CommerceEventType> =
  { [Key in Type]: { type: Key } & CommerceEventData[Key] }[Type];
