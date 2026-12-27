import type { Cart, Product, Variant } from "@spree/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
      onsiteTrack.mockImplementation(() => {
        throw new Error("blocked");
      });

      expect(() => track(viewed)).not.toThrow();
      expect(onsiteTrack).toHaveBeenCalledOnce();
    });
  });
});
