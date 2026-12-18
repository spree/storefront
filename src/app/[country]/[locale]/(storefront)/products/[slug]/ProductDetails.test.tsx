import type { Product } from "@spree/sdk";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { trackViewItem } from "@/lib/analytics/gtm";
import {
  trackKlaviyoAddedToCart,
  trackKlaviyoViewedProduct,
} from "@/lib/analytics/klaviyo";
import { PRODUCT_PAGE_EXPAND } from "@/lib/data/cached";
import { ProductDetails } from "./ProductDetails";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

vi.mock("@/components/products/MediaGallery", () => ({
  MediaGallery: () => null,
}));

vi.mock("@/components/products/ProductCustomFields", () => ({
  ProductCustomFields: () => null,
}));

// The real heart reads the wishlist context; the page only places it.
vi.mock("@/components/wishlist/WishlistButton", () => ({
  WishlistButton: () => null,
}));

const cart = vi.hoisted(() => ({ addItem: vi.fn() }));

vi.mock("@/contexts/CartContext", () => ({
  useCart: () => cart,
}));

const hiddenPricing = vi.hoisted(() => ({
  value: null as { signInHref: string } | null,
}));

vi.mock("@/contexts/HiddenPricingContext", () => ({
  useHiddenPricing: () => hiddenPricing.value,
}));

vi.mock("@/contexts/StoreContext", () => ({
  useStore: () => ({ currency: "USD" }),
}));

vi.mock("@/lib/analytics/gtm", () => ({
  trackAddToCart: vi.fn(),
  trackViewItem: vi.fn(),
}));

vi.mock("@/lib/analytics/klaviyo", () => ({
  trackKlaviyoAddedToCart: vi.fn(),
  trackKlaviyoViewedProduct: vi.fn(),
}));

const productWithoutCustomVariants = {
  id: "product-1",
  name: "Single Variant Product",
  slug: "single-variant-product",
  default_variant_id: "variant-master",
  default_variant: {
    id: "variant-master",
    product_id: "product-1",
    sku: "MASTER-SKU-001",
    options_text: "",
    purchasable: true,
    in_stock: true,
    price: {
      amount: "25.00",
      currency: "USD",
      compare_at_amount: null,
    },
    original_price: null,
  },
  variants: [],
  option_types: [],
  media: [],
  purchasable: true,
  in_stock: true,
  price: {
    amount: "25.00",
    currency: "USD",
    compare_at_amount: null,
  },
  original_price: null,
  description_html: null,
  custom_fields: [],
} as unknown as Product;

describe("ProductDetails", () => {
  it("tracks one view per product, not per product object", () => {
    vi.mocked(trackKlaviyoViewedProduct).mockClear();
    const { rerender } = render(
      <ProductDetails
        product={productWithoutCustomVariants}
        basePath="/us/en"
      />,
    );

    // A cart change refreshes the page with an equal, new product object.
    rerender(
      <ProductDetails
        product={{ ...productWithoutCustomVariants }}
        basePath="/us/en"
      />,
    );
    expect(trackKlaviyoViewedProduct).toHaveBeenCalledTimes(1);

    rerender(
      <ProductDetails
        product={{ ...productWithoutCustomVariants, id: "product-2" }}
        basePath="/us/en"
      />,
    );
    expect(trackKlaviyoViewedProduct).toHaveBeenCalledTimes(2);
  });

  it("sends Klaviyo Added to Cart once the item is in the cart", async () => {
    vi.mocked(trackKlaviyoAddedToCart).mockClear();
    cart.addItem.mockResolvedValueOnce(true);
    render(
      <ProductDetails
        product={productWithoutCustomVariants}
        basePath="/us/en"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /addToCart/ }));

    await waitFor(() => expect(trackKlaviyoAddedToCart).toHaveBeenCalled());
  });

  it("sends no Klaviyo Added to Cart when the add fails", async () => {
    vi.mocked(trackKlaviyoAddedToCart).mockClear();
    cart.addItem.mockClear();
    cart.addItem.mockResolvedValueOnce(false);
    render(
      <ProductDetails
        product={productWithoutCustomVariants}
        basePath="/us/en"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /addToCart/ }));

    await waitFor(() => expect(cart.addItem).toHaveBeenCalled());
    expect(trackKlaviyoAddedToCart).not.toHaveBeenCalled();
  });

  it("requests the default variant for the product page", () => {
    expect(PRODUCT_PAGE_EXPAND).toContain("default_variant");
  });

  it("shows the master SKU when a product has no custom variants", () => {
    render(
      <ProductDetails
        product={productWithoutCustomVariants}
        basePath="/us/en"
      />,
    );

    expect(screen.getByText("sku")).toBeInTheDocument();
    expect(screen.getByText("MASTER-SKU-001")).toBeInTheDocument();
  });

  it("shows the description as text and the details disclosure open", () => {
    render(
      <ProductDetails
        product={{
          ...productWithoutCustomVariants,
          description_html: "<p>Soft cotton</p>",
        }}
        basePath="/us/en"
      />,
    );

    const details = screen.getByRole("button", { name: "details" });
    expect(
      screen.queryByRole("button", { name: "description" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "description" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Soft cotton")).toBeInTheDocument();
    expect(details).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("MASTER-SKU-001")).toBeInTheDocument();

    fireEvent.click(details);

    expect(details).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("MASTER-SKU-001")).not.toBeInTheDocument();
    expect(screen.getByText("Soft cotton")).toBeInTheDocument();
  });

  // Stock with no price cannot be bought, so the status agrees with the button.
  it("shows out of stock for a product in stock that cannot be bought", () => {
    render(
      <ProductDetails
        product={{ ...productWithoutCustomVariants, purchasable: false }}
        basePath="/us/en"
      />,
    );

    expect(screen.getAllByText("outOfStock")).toHaveLength(2);
    expect(screen.queryByText("inStock")).not.toBeInTheDocument();
  });

  it("reads the selected variant, not the product, when there are variants", () => {
    const unbuyable = {
      ...productWithoutCustomVariants.default_variant,
      purchasable: false,
      in_stock: true,
    };

    render(
      <ProductDetails
        product={
          {
            ...productWithoutCustomVariants,
            default_variant: unbuyable,
            variants: [unbuyable],
          } as Product
        }
        basePath="/us/en"
      />,
    );

    expect(screen.getAllByText("outOfStock")).toHaveLength(2);
    expect(screen.queryByText("inStock")).not.toBeInTheDocument();
  });

  // A guest who must sign in to see prices has no cart button to agree with.
  it("shows in stock to a guest on a store that hides prices", () => {
    hiddenPricing.value = { signInHref: "/us/en/account" };

    try {
      render(
        <ProductDetails
          product={{ ...productWithoutCustomVariants, purchasable: false }}
          basePath="/us/en"
        />,
      );

      expect(screen.getByText("inStock")).toBeInTheDocument();
    } finally {
      hiddenPricing.value = null;
    }
  });

  describe("with a variant from a ?variant= link", () => {
    const sized = (id: string, sku: string, purchasable = true) => ({
      ...productWithoutCustomVariants.default_variant,
      id,
      sku,
      options_text: `Size: ${sku}`,
      purchasable,
    });
    const small = sized("variant-s", "S");
    const product = {
      ...productWithoutCustomVariants,
      default_variant: small,
      variants: [
        small,
        sized("variant-m", "M"),
        sized("variant-l", "L", false),
      ],
    } as Product;

    it("opens on that variant and adds it to the cart", async () => {
      cart.addItem.mockClear();
      cart.addItem.mockResolvedValueOnce(true);
      render(
        <ProductDetails
          product={product}
          basePath="/us/en"
          initialVariantId="variant-m"
        />,
      );

      expect(screen.getByText("Size: M")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /addToCart/ }));
      await waitFor(() =>
        expect(cart.addItem).toHaveBeenCalledWith("variant-m", 1, undefined),
      );
    });

    it("opens on an out-of-stock variant and shows it as out of stock", () => {
      render(
        <ProductDetails
          product={product}
          basePath="/us/en"
          initialVariantId="variant-l"
        />,
      );

      expect(screen.getByText("Size: L")).toBeInTheDocument();
      expect(screen.getAllByText("outOfStock")).toHaveLength(2);
    });

    it("reports the linked variant in the view events", () => {
      vi.mocked(trackViewItem).mockClear();
      vi.mocked(trackKlaviyoViewedProduct).mockClear();
      render(
        <ProductDetails
          product={{ ...product, default_variant_id: "variant-s" } as Product}
          basePath="/us/en"
          initialVariantId="variant-m"
        />,
      );

      const linked = expect.objectContaining({ id: "variant-m" });
      expect(trackViewItem).toHaveBeenCalledWith(
        expect.anything(),
        "USD",
        linked,
      );
      expect(trackKlaviyoViewedProduct).toHaveBeenCalledWith(
        expect.anything(),
        "/us/en",
        linked,
      );
    });

    it("reports the product in the view events without a link", () => {
      vi.mocked(trackViewItem).mockClear();
      render(
        <ProductDetails
          product={{ ...product, default_variant_id: "variant-s" } as Product}
          basePath="/us/en"
        />,
      );

      expect(trackViewItem).toHaveBeenCalledWith(
        expect.anything(),
        "USD",
        null,
      );
    });

    it("opens on the default variant for an unknown id", () => {
      render(
        <ProductDetails
          product={product}
          basePath="/us/en"
          initialVariantId="variant-gone"
        />,
      );

      expect(screen.getByText("Size: S")).toBeInTheDocument();
    });
  });

  it("leaves out an option type no variant has a value for", () => {
    const sized = (id: string, name: string) => ({
      ...productWithoutCustomVariants.default_variant,
      id,
      option_values: [
        { id: `ov-${name}`, option_type_id: "ot-size", name, label: name },
      ],
    });
    const small = sized("variant-s", "S");
    const product = {
      ...productWithoutCustomVariants,
      default_variant: small,
      variants: [small, sized("variant-m", "M")],
      option_types: [
        { id: "ot-color", name: "color", label: "Color", kind: "color_swatch" },
        { id: "ot-size", name: "size", label: "Size", kind: "buttons" },
      ],
    } as unknown as Product;

    render(<ProductDetails product={product} basePath="/us/en" />);

    expect(screen.getByRole("group", { name: /^Size/ })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: /^Color/ })).toBeNull();
  });
});
