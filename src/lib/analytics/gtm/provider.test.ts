import type {
  Cart,
  CurrencyCode,
  LineItem,
  Order,
  OrderGroup,
  Product,
  Variant,
} from "@spree/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CommerceEvent, CommerceEventType } from "../events";

/** One sender per event, so the expectations below don't depend on the API. */
async function loadSenders() {
  const { gtm } = await import("./provider");
  const send = <Type extends CommerceEventType>(event: CommerceEvent<Type>) =>
    gtm.handlers[event.type]?.(event);

  return {
    viewItemList: (
      products: Product[],
      listId: string,
      listName: string,
      currency: CurrencyCode,
    ) =>
      send({
        type: "product_list_viewed",
        products,
        listId,
        listName,
        currency,
      }),
    selectItem: (
      product: Product,
      listId: string,
      listName: string,
      index: number,
      currency: CurrencyCode,
    ) =>
      send({
        type: "product_selected",
        product,
        listId,
        listName,
        index,
        currency,
      }),
    viewItem: (
      product: Product,
      currency: CurrencyCode,
      variant: Variant | null,
    ) =>
      send({
        type: "product_viewed",
        product,
        variant,
        currency,
        basePath: "/us/en",
      }),
    quickSearch: (
      products: Product[],
      searchTerm: string,
      currency: CurrencyCode,
    ) =>
      send({
        type: "search_performed",
        products,
        searchTerm,
        source: "quick-search",
        currency,
      }),
    viewSearchResults: (
      products: Product[],
      searchTerm: string,
      currency: CurrencyCode,
    ) =>
      send({
        type: "search_performed",
        products,
        searchTerm,
        source: "search-results",
        currency,
      }),
    addToCart: (
      product: Product,
      variant: Variant | null,
      quantity: number,
      currency: CurrencyCode,
    ) =>
      send({
        type: "product_added_to_cart",
        product,
        variant,
        quantity,
        currency,
        basePath: "/us/en",
      }),
    removeFromCart: (lineItem: LineItem, currency: CurrencyCode) =>
      send({ type: "product_removed_from_cart", lineItem, currency }),
    viewCart: (cart: Cart) => send({ type: "cart_viewed", cart }),
    beginCheckout: (cart: Cart) => send({ type: "checkout_started", cart }),
    addShippingInfo: (cart: Cart, deliveryMethod?: string) =>
      send({ type: "delivery_chosen", cart, deliveryMethod }),
    addPaymentInfo: (cart: Cart, paymentType?: string) =>
      send({ type: "payment_chosen", cart, paymentType }),
    purchase: (order: Order | OrderGroup) =>
      send({ type: "order_completed", order }),
  };
}

const EUR = "EUR" as CurrencyCode;

const shirt = {
  id: "prod_1",
  name: "Linen Shirt",
  slug: "linen-shirt",
  default_variant_id: "variant_1",
  price: { amount: "40.00", currency: "EUR" },
  original_price: { amount: "50.00", currency: "EUR" },
  categories: [{ name: "Shirts" }, { name: "Sale" }],
} as unknown as Product;

const giftCard = {
  id: "prod_2",
  name: "Gift Card",
  slug: "gift-card",
  price: null,
  original_price: null,
} as unknown as Product;

const largeShirt = {
  id: "variant_2",
  sku: "SHIRT-L",
  options_text: "Size: L",
  price: { amount: "45.50", currency: "EUR" },
  original_price: { amount: "45.50", currency: "EUR" },
} as unknown as Variant;

const shirtLine = {
  id: "li_1",
  variant_id: "variant_1",
  name: "Linen Shirt",
  slug: "linen-shirt",
  options_text: "Size: M",
  price: "40.00",
  quantity: 2,
  total: "70.00",
  discount_total: "-10.00",
} as unknown as LineItem;

const beltLine = {
  id: "li_2",
  variant_id: "variant_9",
  name: "Belt",
  slug: "belt",
  options_text: "",
  price: "19.90",
  quantity: 1,
  total: "19.90",
  discount_total: "0.0",
} as unknown as LineItem;

const cart = {
  id: "cart_1",
  currency: "EUR",
  item_total: "99.90",
  total: "94.90",
  items: [shirtLine, beltLine],
  discounts: [{ code: null }, { code: "SUMMER" }],
} as unknown as Cart;

const shirtLineItem = {
  item_id: "li_1",
  item_name: "Linen Shirt",
  price: 40,
  quantity: 2,
  item_variant: "Size: M",
  discount: 5,
};

const beltLineItem = {
  item_id: "li_2",
  item_name: "Belt",
  price: 19.9,
  quantity: 1,
};

const cartItems = [
  { ...shirtLineItem, index: 0 },
  { ...beltLineItem, index: 1 },
];

function dataLayer(): unknown[] {
  return (window as unknown as { dataLayer?: unknown[] }).dataLayer ?? [];
}

/** Every event first clears the previous one's ecommerce object. */
function pushed(event: string, ecommerce: Record<string, unknown>) {
  return [{ ecommerce: null }, { event, ecommerce }];
}

describe("GTM dataLayer payloads", () => {
  let send: Awaited<ReturnType<typeof loadSenders>>;
  let stored: Map<string, string>;

  beforeEach(async () => {
    delete (window as unknown as { dataLayer?: unknown[] }).dataLayer;
    stored = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
    });
    // The deduplication keys live in the module.
    vi.resetModules();
    send = await loadSenders();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("view_item_list", () => {
    const listed = pushed("view_item_list", {
      item_list_id: "all-products",
      item_list_name: "All Products",
      currency: "EUR",
      items: [
        {
          item_id: "variant_1",
          item_name: "Linen Shirt",
          price: 40,
          discount: 10,
          index: 0,
          item_list_id: "all-products",
          item_list_name: "All Products",
          item_category: "Shirts",
        },
        {
          item_id: "prod_2",
          item_name: "Gift Card",
          price: undefined,
          index: 1,
          item_list_id: "all-products",
          item_list_name: "All Products",
        },
      ],
    });

    it("sends the products with their positions", () => {
      send.viewItemList([shirt, giftCard], "all-products", "All Products", EUR);

      expect(dataLayer()).toStrictEqual(listed);
    });

    it("sends the same list once in a row", () => {
      send.viewItemList([shirt, giftCard], "all-products", "All Products", EUR);
      send.viewItemList([shirt, giftCard], "all-products", "All Products", EUR);

      expect(dataLayer()).toStrictEqual(listed);
    });

    it("sends the same products again as another list", () => {
      send.viewItemList([shirt], "all-products", "All Products", EUR);
      send.viewItemList([shirt], "category-shirts", "Shirts", EUR);
      send.viewItemList([shirt], "all-products", "All Products", EUR);

      expect(dataLayer()).toHaveLength(6);
    });

    it("sends nothing for an empty list", () => {
      send.viewItemList([], "all-products", "All Products", EUR);

      expect(dataLayer()).toStrictEqual([]);
    });
  });

  it("sends select_item with the product's position in its list", () => {
    send.selectItem(shirt, "category-shirts", "Shirts", 3, EUR);

    expect(dataLayer()).toStrictEqual(
      pushed("select_item", {
        item_list_id: "category-shirts",
        item_list_name: "Shirts",
        currency: "EUR",
        items: [
          {
            item_id: "variant_1",
            item_name: "Linen Shirt",
            price: 40,
            discount: 10,
            index: 3,
            item_list_id: "category-shirts",
            item_list_name: "Shirts",
            item_category: "Shirts",
          },
        ],
      }),
    );
  });

  describe("view_item", () => {
    it("sends the product", () => {
      send.viewItem(shirt, EUR, null);

      expect(dataLayer()).toStrictEqual(
        pushed("view_item", {
          currency: "EUR",
          value: 40,
          items: [
            {
              item_id: "variant_1",
              item_name: "Linen Shirt",
              price: 40,
              discount: 10,
              item_category: "Shirts",
            },
          ],
        }),
      );
    });

    it("sends a variant's SKU, options and price", () => {
      send.viewItem(shirt, EUR, largeShirt);

      expect(dataLayer()).toStrictEqual(
        pushed("view_item", {
          currency: "EUR",
          value: 45.5,
          items: [
            {
              item_id: "SHIRT-L",
              item_name: "Linen Shirt",
              price: 45.5,
              item_variant: "Size: L",
              item_category: "Shirts",
            },
          ],
        }),
      );
    });

    it("sends a zero value for a product without a price", () => {
      send.viewItem(giftCard, EUR, null);

      expect(dataLayer()).toStrictEqual(
        pushed("view_item", {
          currency: "EUR",
          value: 0,
          items: [
            { item_id: "prod_2", item_name: "Gift Card", price: undefined },
          ],
        }),
      );
    });
  });

  describe("view_search_results", () => {
    function results(listId: string, listName: string) {
      return pushed("view_search_results", {
        search_term: "linen",
        currency: "EUR",
        items: [
          {
            item_id: "variant_1",
            item_name: "Linen Shirt",
            price: 40,
            discount: 10,
            index: 0,
            item_list_id: listId,
            item_list_name: listName,
            item_category: "Shirts",
          },
        ],
      });
    }

    it("sends the results page's products", () => {
      send.viewSearchResults([shirt], "linen", EUR);

      expect(dataLayer()).toStrictEqual(
        results("search-results", "Search Results"),
      );
    });

    it("sends the same results page once in a row", () => {
      send.viewSearchResults([shirt], "linen", EUR);
      send.viewSearchResults([shirt], "linen", EUR);

      expect(dataLayer()).toHaveLength(2);
    });

    it("sends the same products again for another term", () => {
      send.viewSearchResults([shirt], "linen", EUR);
      send.viewSearchResults([shirt], "shirt", EUR);

      expect(dataLayer()).toHaveLength(4);
    });

    it("sends nothing for a results page without products", () => {
      send.viewSearchResults([], "linen", EUR);

      expect(dataLayer()).toStrictEqual([]);
    });

    it("sends quick search under its own list", () => {
      send.quickSearch([shirt], "linen", EUR);

      expect(dataLayer()).toStrictEqual(
        results("quick-search", "Quick Search"),
      );
    });

    it("sends every quick search, repeated or empty", () => {
      send.quickSearch([shirt], "linen", EUR);
      send.quickSearch([shirt], "linen", EUR);
      send.quickSearch([], "linnen", EUR);

      expect(dataLayer()).toStrictEqual([
        ...results("quick-search", "Quick Search"),
        ...results("quick-search", "Quick Search"),
        ...pushed("view_search_results", {
          search_term: "linnen",
          currency: "EUR",
          items: [],
        }),
      ]);
    });
  });

  describe("add_to_cart", () => {
    it("sends the variant, the quantity and their value", () => {
      send.addToCart(shirt, largeShirt, 3, EUR);

      expect(dataLayer()).toStrictEqual(
        pushed("add_to_cart", {
          currency: "EUR",
          value: 136.5,
          items: [
            {
              item_id: "SHIRT-L",
              item_name: "Linen Shirt",
              price: 45.5,
              item_variant: "Size: L",
              item_category: "Shirts",
              quantity: 3,
            },
          ],
        }),
      );
    });

    it("sends a product without variants", () => {
      send.addToCart(giftCard, null, 1, EUR);

      expect(dataLayer()).toStrictEqual(
        pushed("add_to_cart", {
          currency: "EUR",
          value: 0,
          items: [
            {
              item_id: "prod_2",
              item_name: "Gift Card",
              price: undefined,
              quantity: 1,
            },
          ],
        }),
      );
    });
  });

  it("sends remove_from_cart with the line's total and unit discount", () => {
    send.removeFromCart(shirtLine, EUR);

    expect(dataLayer()).toStrictEqual(
      pushed("remove_from_cart", {
        currency: "EUR",
        value: 70,
        items: [shirtLineItem],
      }),
    );
  });

  describe("view_cart", () => {
    it("sends the cart's items and their total", () => {
      send.viewCart(cart);

      expect(dataLayer()).toStrictEqual(
        pushed("view_cart", { currency: "EUR", value: 99.9, items: cartItems }),
      );
    });

    it("sends no items for a cart without any", () => {
      send.viewCart({ ...cart, items: undefined } as unknown as Cart);

      expect(dataLayer()).toStrictEqual(
        pushed("view_cart", { currency: "EUR", value: 99.9, items: [] }),
      );
    });
  });

  describe("begin_checkout", () => {
    it("sends the cart's total, coupon and items", () => {
      send.beginCheckout(cart);

      expect(dataLayer()).toStrictEqual(
        pushed("begin_checkout", {
          currency: "EUR",
          value: 94.9,
          coupon: "SUMMER",
          items: cartItems,
        }),
      );
    });

    it("leaves the coupon out without a discount code", () => {
      send.beginCheckout({ ...cart, discounts: [] } as unknown as Cart);

      expect(dataLayer()).toStrictEqual(
        pushed("begin_checkout", {
          currency: "EUR",
          value: 94.9,
          items: cartItems,
        }),
      );
    });
  });

  describe("add_shipping_info", () => {
    it("sends the delivery method's name", () => {
      send.addShippingInfo(cart, "Express");

      expect(dataLayer()).toStrictEqual(
        pushed("add_shipping_info", {
          currency: "EUR",
          value: 94.9,
          coupon: "SUMMER",
          shipping_tier: "Express",
          items: cartItems,
        }),
      );
    });

    it("leaves an unknown delivery method out", () => {
      send.addShippingInfo(cart);

      expect(dataLayer()).toStrictEqual(
        pushed("add_shipping_info", {
          currency: "EUR",
          value: 94.9,
          coupon: "SUMMER",
          items: cartItems,
        }),
      );
    });
  });

  describe("add_payment_info", () => {
    it("sends the payment type", () => {
      send.addPaymentInfo(cart, "Credit card");

      expect(dataLayer()).toStrictEqual(
        pushed("add_payment_info", {
          currency: "EUR",
          value: 94.9,
          coupon: "SUMMER",
          payment_type: "Credit card",
          items: cartItems,
        }),
      );
    });

    it("leaves an unknown payment type out", () => {
      send.addPaymentInfo(cart);

      expect(dataLayer()).toStrictEqual(
        pushed("add_payment_info", {
          currency: "EUR",
          value: 94.9,
          coupon: "SUMMER",
          items: cartItems,
        }),
      );
    });
  });

  describe("purchase", () => {
    const order = {
      ...cart,
      id: "or_1",
      number: "R100",
      tax_total: "8.10",
      delivery_total: "5.00",
    } as unknown as Order;

    const purchased = pushed("purchase", {
      currency: "EUR",
      value: 94.9,
      coupon: "SUMMER",
      transaction_id: "R100",
      tax: 8.1,
      shipping: 5,
      items: cartItems,
    });

    it("sends the order's number, tax and shipping", () => {
      send.purchase(order);

      expect(dataLayer()).toStrictEqual(purchased);
    });

    it("sends an order split between sellers as one purchase", () => {
      send.purchase({
        number: "G200",
        currency: "EUR",
        total: "94.90",
        tax_total: "8.10",
        delivery_total: "5.00",
        orders: [
          { ...order, items: [shirtLine], discounts: [] },
          { ...order, items: [beltLine] },
        ],
      } as unknown as OrderGroup);

      expect(dataLayer()).toStrictEqual(
        pushed("purchase", {
          currency: "EUR",
          value: 94.9,
          coupon: "SUMMER",
          transaction_id: "G200",
          tax: 8.1,
          shipping: 5,
          items: cartItems,
        }),
      );
    });

    it("sends an order once per browser, even after a reload", async () => {
      send.purchase(order);
      vi.resetModules();
      (await loadSenders()).purchase(order);

      expect(dataLayer()).toStrictEqual(purchased);
      expect([...stored]).toEqual([["gtm_purchase_R100", "1"]]);
    });

    it("sends the purchase when storage is unavailable", () => {
      vi.stubGlobal("localStorage", {
        getItem: () => {
          throw new Error("denied");
        },
        setItem: () => {
          throw new Error("denied");
        },
      });

      send.purchase(order);

      expect(dataLayer()).toStrictEqual(purchased);
    });
  });
});
