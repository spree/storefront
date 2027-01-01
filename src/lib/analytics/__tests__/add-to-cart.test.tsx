import type { Product } from "@spree/sdk";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductDetails } from "@/app/[country]/[locale]/(storefront)/products/[slug]/ProductDetails";
import { clearConsent, setUpConsent } from "./shopper";

const cart = vi.hoisted(() => ({ addItem: vi.fn() }));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));
vi.mock("@/components/products/MediaGallery", () => ({
  MediaGallery: () => null,
}));
vi.mock("@/components/wishlist/WishlistButton", () => ({
  WishlistButton: () => null,
}));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => cart }));
vi.mock("@/contexts/StoreContext", () => ({
  useStore: () => ({ currency: "USD" }),
}));

const product = {
  id: "prod_1",
  name: "Mug",
  slug: "mug",
  default_variant_id: "variant_1",
  default_variant: { id: "variant_1", sku: "MUG" },
  variants: [],
  option_types: [],
  media: [],
  purchasable: true,
  in_stock: true,
  price: { amount: "25.00", currency: "USD" },
  original_price: null,
  custom_fields: [],
} as unknown as Product;

const vendorWindow = window as unknown as {
  dataLayer?: { event?: string }[];
  klaviyo?: unknown;
};

/** What each vendor receives when the shopper presses Add to cart. */
describe("adding to the cart, as the vendors see it", () => {
  const klaviyoTrack = vi.fn();

  beforeEach(() => {
    setUpConsent("gtm klaviyo", { analytics: true, marketing: true });
    klaviyoTrack.mockReset();
    cart.addItem.mockReset();
    vendorWindow.dataLayer = [];
    vendorWindow.klaviyo = { track: klaviyoTrack, identify: vi.fn() };
  });

  afterEach(() => {
    clearConsent();
    delete vendorWindow.dataLayer;
    delete vendorWindow.klaviyo;
  });

  const gtmEvents = () =>
    vendorWindow.dataLayer?.flatMap(({ event }) => event ?? []);
  const klaviyoEvents = () => klaviyoTrack.mock.calls.map(([name]) => name);

  function pressAddToCart() {
    render(<ProductDetails product={product} basePath="/us/en" />);
    expect(gtmEvents()).toEqual(["view_item"]);
    expect(klaviyoEvents()).toEqual(["Viewed Product"]);
    fireEvent.click(screen.getByRole("button", { name: /addToCart/ }));
  }

  it("tells both once the item is in the cart", async () => {
    cart.addItem.mockResolvedValue(true);
    pressAddToCart();

    await waitFor(() =>
      expect(klaviyoEvents()).toEqual(["Viewed Product", "Added to Cart"]),
    );
    expect(gtmEvents()).toEqual(["view_item", "add_to_cart"]);
  });

  it("tells neither when the add fails", async () => {
    cart.addItem.mockResolvedValue(false);
    pressAddToCart();
    // Resolves after the failed add has been handled.
    await act(async () => {});

    expect(cart.addItem).toHaveBeenCalledOnce();
    expect(gtmEvents()).toEqual(["view_item"]);
    expect(klaviyoEvents()).toEqual(["Viewed Product"]);
  });
});
