import type { Cart, Product, Variant } from "@spree/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearConsent, setUpConsent } from "../__tests__/shopper";
import type { CommerceEvent, CommerceEventType } from "../events";
import { track } from "../index";
import { klaviyo } from "./provider";

function send<Type extends CommerceEventType>(event: CommerceEvent<Type>) {
  klaviyo.handlers[event.type]?.(event);
}

const product = {
  id: "prod_1",
  name: "Linen Shirt",
  slug: "linen-shirt",
  thumbnail_url: "https://cdn.example.com/shirt.webp",
  price: { amount: "49.90", currency: "EUR" },
  default_variant: { id: "variant_1", sku: "SHIRT-M" },
  categories: [{ name: "Shirts" }],
} as unknown as Product;

const cart = {
  id: "cart_1",
  email: "ada@example.com",
  total: "104.80",
  items: [
    {
      id: "li_1",
      variant_id: "variant_1",
      name: "Linen Shirt",
      slug: "linen-shirt",
      price: "49.90",
      quantity: 2,
      thumbnail_url: "https://cdn.example.com/shirt.webp",
    },
  ],
} as unknown as Cart;

const viewed = {
  type: "product_viewed",
  product,
  variant: null,
  currency: "EUR",
  basePath: "/us/en",
} as const;

const added = {
  ...viewed,
  type: "product_added_to_cart",
  quantity: 1,
} as const;

const started = {
  type: "checkout_email_provided",
  cart,
  basePath: "/us/en",
} as const;

describe("Klaviyo onsite events", () => {
  const onsiteTrack = vi.fn();
  const identify = vi.fn();

  afterEach(() => {
    delete (window as unknown as { klaviyo?: unknown }).klaviyo;
    clearConsent();
    vi.restoreAllMocks();
  });

  describe("without Klaviyo's script", () => {
    it("does nothing", () => {
      expect(() => {
        send(viewed);
        send(added);
        send(started);
        send({ type: "customer_identified", email: "ada@example.com" });
      }).not.toThrow();
    });
  });

  describe("with Klaviyo's script", () => {
    beforeEach(() => {
      onsiteTrack.mockReset();
      identify.mockReset();
      (window as unknown as { klaviyo: unknown }).klaviyo = {
        track: onsiteTrack,
        identify,
      };
    });

    it("sends Viewed Product with Klaviyo's item properties", () => {
      send(viewed);

      expect(onsiteTrack).toHaveBeenCalledWith("Viewed Product", {
        ProductID: "prod_1",
        SKU: "SHIRT-M",
        ProductName: "Linen Shirt",
        ItemPrice: 49.9,
        ProductURL: `${window.location.origin}/us/en/products/linen-shirt`,
        ImageURL: "https://cdn.example.com/shirt.webp",
        Categories: ["Shirts"],
      });
    });

    it("sends Viewed Product with a linked variant's SKU and price", () => {
      send({
        ...viewed,
        variant: {
          id: "variant_2",
          sku: "SHIRT-L",
          price: { amount: "54.90", currency: "EUR" },
        } as unknown as Variant,
      });

      expect(onsiteTrack).toHaveBeenCalledWith(
        "Viewed Product",
        expect.objectContaining({ SKU: "SHIRT-L", ItemPrice: 54.9 }),
      );
    });

    it("sends Added to Cart with the quantity and its value", () => {
      send({ ...added, quantity: 2 });

      expect(onsiteTrack).toHaveBeenCalledWith(
        "Added to Cart",
        expect.objectContaining({
          ProductName: "Linen Shirt",
          Quantity: 2,
          $value: 99.8,
          AddedItemQuantity: 2,
        }),
      );
    });

    it("sends Started Checkout keyed by the cart and the time, linking to the cart page", () => {
      vi.spyOn(Date, "now").mockReturnValue(1_793_800_000_000);

      send(started);

      expect(onsiteTrack).toHaveBeenCalledWith("Started Checkout", {
        $event_id: "cart_1_1793800000",
        $value: 104.8,
        ItemNames: ["Linen Shirt"],
        Items: [
          {
            ProductID: "variant_1",
            ProductName: "Linen Shirt",
            Quantity: 2,
            ItemPrice: 49.9,
            RowTotal: 99.8,
            ProductURL: `${window.location.origin}/us/en/products/linen-shirt`,
            ImageURL: "https://cdn.example.com/shirt.webp",
          },
        ],
        CheckoutURL: `${window.location.origin}/us/en/cart`,
      });
    });

    it("identifies the shopper by email", () => {
      send({ type: "customer_identified", email: "ada@example.com" });

      expect(identify).toHaveBeenCalledWith({ email: "ada@example.com" });
    });

    it("identifies nobody without an email", () => {
      send({ type: "customer_identified", email: "" });

      expect(identify).not.toHaveBeenCalled();
    });

    it("never lets Klaviyo break the page", () => {
      setUpConsent("klaviyo", { marketing: true });
      onsiteTrack.mockImplementation(() => {
        throw new Error("blocked");
      });

      expect(() => track(viewed)).not.toThrow();
      expect(onsiteTrack).toHaveBeenCalledOnce();
    });
  });
});

describe("Klaviyo and the shopper's choice", () => {
  const page = window as unknown as {
    klaviyo?: { track: (...args: unknown[]) => Promise<unknown> };
    _klOnsite?: unknown[][];
  };

  afterEach(() => {
    clearConsent();
    delete page.klaviyo;
    delete page._klOnsite;
    vi.unstubAllGlobals();
  });

  it("drops the events Klaviyo held back only when marketing is refused", async () => {
    const removeItem = vi.fn();
    vi.stubGlobal("localStorage", { removeItem });

    await klaviyo.forgetRefused?.({ marketing: true });
    expect(removeItem).not.toHaveBeenCalled();

    await klaviyo.forgetRefused?.({ marketing: false });
    expect(removeItem).toHaveBeenCalledWith("kl-post-identification-sync");
  });

  it("queues events for the script as soon as marketing is allowed", async () => {
    klaviyo.applyConsent?.({ analytics: true, marketing: true });

    send({ type: "customer_identified", email: "ada@example.com" });
    const done = vi.fn();
    const result = page.klaviyo?.track("Viewed Product", { SKU: "A" }, done);

    const [identified, tracked] = page._klOnsite ?? [];
    expect(identified.slice(0, 2)).toEqual([
      "identify",
      { email: "ada@example.com" },
    ]);
    expect(tracked.slice(0, 3)).toEqual([
      "track",
      "Viewed Product",
      { SKU: "A" },
    ]);
    // klaviyo.js runs the queued call, then calls its last argument.
    (tracked.at(-1) as (value: unknown) => void)(true);
    expect(await result).toBe(true);
    expect(done).toHaveBeenCalledWith(true);
  });

  it("drops the calls still waiting when marketing is withdrawn", () => {
    klaviyo.applyConsent?.({ marketing: true });
    send({ type: "customer_identified", email: "ada@example.com" });
    expect(page._klOnsite).toHaveLength(1);

    klaviyo.applyConsent?.({ marketing: false });
    expect(page._klOnsite).toEqual([]);
  });

  it("leaves no queue when marketing is refused", () => {
    klaviyo.applyConsent?.({ analytics: true, marketing: false });

    expect(page.klaviyo).toBeUndefined();
    expect(page._klOnsite).toBeUndefined();
  });

  it("drops the identity cookies only when marketing is refused", async () => {
    for (const name of ["__kla_id", "__kle_id", "cart"]) {
      // biome-ignore lint/suspicious/noDocumentCookie: jsdom has no Cookie Store API
      document.cookie = `${name}=1; path=/`;
    }

    await klaviyo.forgetRefused?.({ marketing: true });
    expect(document.cookie).toContain("__kla_id=1");

    await klaviyo.forgetRefused?.({ analytics: true, marketing: false });
    expect(document.cookie).toBe("cart=1");
  });
});
