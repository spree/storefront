import type { Product } from "@spree/sdk";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProductCard } from "@/components/products/ProductCard";
import { getVariantSwatchStyle } from "@/components/products/ProductVariantSwatches";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${JSON.stringify(values)}` : key,
  useLocale: () => "en",
}));

const track = vi.hoisted(() => vi.fn());
vi.mock("@/lib/analytics", () => ({ track }));

// The real heart reads the wishlist context; the card only places it.
vi.mock("@/components/wishlist/WishlistButton", () => ({
  WishlistButton: ({
    productName,
    variantId,
  }: {
    productName: string;
    variantId: string;
  }) => (
    <button type="button" data-variant-id={variantId}>
      {`wishlist:${productName}`}
    </button>
  ),
}));

vi.mock("@/contexts/StoreContext", () => ({
  useStore: () => ({ currency: "USD", locale: "en", loading: false }),
}));

/** The context the last card click left for the product page. */
function savedContext() {
  const raw = window.sessionStorage.getItem("spree:product-card-context");
  if (!raw) return null;
  const { savedAt: _savedAt, ...context } = JSON.parse(raw);
  return context;
}

beforeEach(() => {
  window.sessionStorage.clear();
});

// Minimal product fixtures — cast to Product for component props
const baseProduct = {
  id: "prod-1",
  name: "Classic T-Shirt",
  slug: "classic-t-shirt",
  purchasable: true,
  thumbnail_url: "https://example.com/shirt.jpg",
  price: {
    amount: "25.00",
    currency: "USD",
    compare_at_amount: null,
  },
  original_price: {
    amount: "25.00",
    currency: "USD",
  },
} as unknown as Product;

const saleProduct = {
  id: "prod-2",
  name: "Sale T-Shirt",
  slug: "sale-t-shirt",
  purchasable: true,
  thumbnail_url: "https://example.com/shirt.jpg",
  price: {
    amount: "15.00",
    currency: "USD",
    compare_at_amount: null,
  },
  original_price: {
    amount: "25.00",
    currency: "USD",
  },
} as unknown as Product;

const outOfStockProduct = {
  id: "prod-3",
  name: "Sold Out Item",
  slug: "sold-out-item",
  purchasable: false,
  thumbnail_url: "https://example.com/shirt.jpg",
  price: {
    amount: "25.00",
    currency: "USD",
    compare_at_amount: null,
  },
  original_price: {
    amount: "25.00",
    currency: "USD",
  },
} as unknown as Product;

const noImageProduct = {
  id: "prod-4",
  name: "No Image Product",
  slug: "no-image",
  purchasable: true,
  thumbnail_url: null,
  price: {
    amount: "25.00",
    currency: "USD",
    compare_at_amount: null,
  },
  original_price: {
    amount: "25.00",
    currency: "USD",
  },
} as unknown as Product;

describe("ProductCard", () => {
  it("renders product name and price", () => {
    render(<ProductCard product={baseProduct} basePath="/us/en" />);

    expect(screen.getByText("Classic T-Shirt")).toBeInTheDocument();
    expect(screen.getByText("$25.00")).toBeInTheDocument();
  });

  it("links to the product page", () => {
    render(<ProductCard product={baseProduct} basePath="/us/en" />);

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/us/en/products/classic-t-shirt");
  });

  it("shows the discount badge when on sale", () => {
    render(<ProductCard product={saleProduct} basePath="/us/en" />);

    // 15.00 against 25.00 is 40% off.
    expect(screen.getByText('discount:{"percent":40}')).toBeInTheDocument();
  });

  it("shows strikethrough price when on sale", () => {
    render(<ProductCard product={saleProduct} basePath="/us/en" />);

    expect(screen.getByText("$15.00")).toBeInTheDocument();
    expect(screen.getByText("$25.00")).toBeInTheDocument();
    const strikethrough = screen.getByText("$25.00");
    expect(strikethrough).toHaveClass("line-through");
  });

  it("does not show Sale badge for regular price products", () => {
    render(<ProductCard product={baseProduct} basePath="/us/en" />);

    expect(screen.queryByText(/^discount/)).not.toBeInTheDocument();
    expect(screen.queryByText("sale")).not.toBeInTheDocument();
  });

  it("shows Out of Stock for non-purchasable products", () => {
    render(<ProductCard product={outOfStockProduct} basePath="/us/en" />);

    expect(screen.getByText("outOfStock")).toBeInTheDocument();
  });

  it("renders image when thumbnail_url is provided", () => {
    render(<ProductCard product={baseProduct} basePath="/us/en" />);

    const img = screen.getByRole("img");
    expect(img).toHaveAttribute("src", "https://example.com/shirt.jpg");
    expect(img).toHaveAttribute("alt", "Classic T-Shirt");
  });

  it("renders the no-image label when there is no thumbnail", () => {
    render(<ProductCard product={noImageProduct} basePath="/us/en" />);

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("noImageAvailable")).toBeInTheDocument();
  });

  it("renders the listing variant with the compare-at price at text-sm", () => {
    render(
      <ProductCard product={saleProduct} basePath="/us/en" variant="listing" />,
    );

    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
      "Sale T-Shirt",
    );
    expect(screen.getByText("$25.00")).toHaveClass("line-through", "text-sm");
  });

  it("uses empty basePath by default", () => {
    render(<ProductCard product={baseProduct} />);

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/products/classic-t-shirt");
  });

  describe("colour swatches", () => {
    function colorValue(name: string, colorCode: string | null) {
      return {
        id: `optval_${name}`,
        option_type_id: "opt_color",
        name: name.toLowerCase(),
        label: name,
        position: 1,
        color_code: colorCode,
        option_type_name: "color",
        option_type_label: "Color",
        image_url: null,
      };
    }

    const swatchProduct = {
      ...baseProduct,
      default_variant_id: "var-black",
      variants: [
        {
          id: "var-black",
          purchasable: true,
          thumbnail_url: "https://example.com/black.jpg",
          price: { amount: "25.00", currency: "USD", compare_at_amount: null },
          original_price: null,
          option_values: [colorValue("Black", "#000000")],
        },
        {
          id: "var-red",
          purchasable: false,
          thumbnail_url: "https://example.com/red.jpg",
          price: { amount: "30.00", currency: "USD", compare_at_amount: null },
          original_price: null,
          option_values: [colorValue("Red", null)],
        },
      ],
    } as unknown as Product;

    it("renders one swatch per colour on listing cards", () => {
      render(<ProductCard product={swatchProduct} variant="listing" />);

      const group = screen.getByRole("group", { name: "productColors" });
      expect(group).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Black" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      expect(screen.getByRole("button", { name: "Red" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      // The card keeps its heading and stretched link.
      expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(
        "Classic T-Shirt",
      );
      expect(screen.getByRole("link")).toHaveAttribute(
        "href",
        "/products/classic-t-shirt",
      );
    });

    it("shows the default variant first, then the hovered colour's variant", () => {
      render(<ProductCard product={swatchProduct} variant="listing" />);

      expect(screen.getByRole("img")).toHaveAttribute(
        "src",
        "https://example.com/black.jpg",
      );
      expect(screen.getByText("$25.00")).toBeInTheDocument();
      expect(screen.queryByText("outOfStock")).not.toBeInTheDocument();

      fireEvent.mouseEnter(screen.getByRole("button", { name: "Red" }));

      expect(screen.getByRole("img")).toHaveAttribute(
        "src",
        "https://example.com/red.jpg",
      );
      expect(screen.getByText("$30.00")).toBeInTheDocument();
      expect(screen.getByText("outOfStock")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Red" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    });

    it("shows the same swatches on the carousel card as in a grid", () => {
      render(<ProductCard product={swatchProduct} />);

      expect(screen.getByRole("button", { name: "Black" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Red" })).toBeInTheDocument();
    });

    it("puts the wishlist heart on the tile for the shown variant", () => {
      render(<ProductCard product={swatchProduct} variant="listing" />);

      const heart = screen.getByRole("button", {
        name: `wishlist:${swatchProduct.name}`,
      });
      expect(heart).toHaveAttribute("data-variant-id", "var-black");
      fireEvent.mouseEnter(screen.getByRole("button", { name: "Red" }));
      expect(heart).toHaveAttribute("data-variant-id", "var-red");
    });

    it("links to the clean product URL whatever colour is picked", () => {
      render(
        <ProductCard
          product={swatchProduct}
          basePath="/us/en"
          categoryId="ctg_1"
          variant="listing"
        />,
      );
      const link = screen.getByRole("link");
      const cleanHref = "/us/en/products/classic-t-shirt";
      expect(link).toHaveAttribute("href", cleanHref);

      fireEvent.mouseEnter(screen.getByRole("button", { name: "Red" }));
      expect(link).toHaveAttribute("href", cleanHref);
      fireEvent.click(screen.getByRole("button", { name: "Red" }));
      expect(link).toHaveAttribute("href", cleanHref);
    });

    it("hands the shown colour and category to the product page on click", () => {
      render(
        <ProductCard
          product={swatchProduct}
          categoryId="ctg_1"
          variant="listing"
        />,
      );
      const link = screen.getByRole("link");
      link.addEventListener("click", (event) => event.preventDefault());

      fireEvent.mouseEnter(screen.getByRole("button", { name: "Red" }));
      fireEvent.click(link);
      expect(savedContext()).toEqual({
        productId: swatchProduct.id,
        variantId: "var-red",
        categoryId: "ctg_1",
      });

      fireEvent.mouseEnter(screen.getByRole("button", { name: "Black" }));
      fireEvent.click(link);
      expect(savedContext()).toEqual({
        productId: swatchProduct.id,
        variantId: null,
        categoryId: "ctg_1",
      });
    });

    it("leaves no context for a click that opens a new tab", () => {
      render(<ProductCard product={swatchProduct} variant="listing" />);
      const link = screen.getByRole("link");
      link.addEventListener("click", (event) => event.preventDefault());

      fireEvent.mouseEnter(screen.getByRole("button", { name: "Red" }));
      fireEvent.click(link, { metaKey: true });
      fireEvent.click(link, { ctrlKey: true });
      expect(savedContext()).toBeNull();
    });

    it("reports the picked colour's variant when the card is clicked", () => {
      render(
        <ProductCard
          product={swatchProduct}
          index={0}
          listId="products"
          listName="Products"
          currency="USD"
        />,
      );
      const link = screen.getByRole("link");
      link.addEventListener("click", (event) => event.preventDefault());

      fireEvent.click(link);
      expect(track).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: "product_selected", variant: null }),
      );
      fireEvent.click(screen.getByRole("button", { name: "Red" }));
      fireEvent.click(link);
      expect(track).toHaveBeenLastCalledWith(
        expect.objectContaining({
          type: "product_selected",
          variant: expect.objectContaining({ id: "var-red" }),
        }),
      );
    });

    it("returns to the default size after a colour that lacks it", () => {
      const size = (name: string) => ({
        ...colorValue(name, null),
        option_type_id: "opt_size",
        option_type_name: "size",
        option_type_label: "Size",
      });
      const [black, red] = swatchProduct.variants ?? [];
      const sizedProduct = {
        ...swatchProduct,
        variants: [
          { ...black, option_values: [...black.option_values, size("S")] },
          {
            ...black,
            id: "var-black-m",
            option_values: [...black.option_values, size("M")],
          },
          { ...red, option_values: [...red.option_values, size("M")] },
        ],
      } as Product;
      render(<ProductCard product={sizedProduct} />);
      const link = screen.getByRole("link");
      link.addEventListener("click", (event) => event.preventDefault());

      fireEvent.click(screen.getByRole("button", { name: "Red" }));
      fireEvent.click(link);
      expect(savedContext()?.variantId).toBe("var-red");
      fireEvent.click(screen.getByRole("button", { name: "Black" }));
      fireEvent.click(link);
      expect(savedContext()?.variantId).toBeNull();
    });

    it("renders no swatches when no option is a colour", () => {
      const sizedProduct = {
        ...baseProduct,
        default_variant_id: "var-s",
        variants: [
          {
            id: "var-s",
            purchasable: true,
            thumbnail_url: null,
            price: { amount: "25.00", currency: "USD" },
            original_price: null,
            option_values: [
              {
                ...colorValue("S", null),
                option_type_name: "size",
                option_type_label: "Size",
              },
            ],
          },
        ],
      } as unknown as Product;

      render(<ProductCard product={sizedProduct} variant="listing" />);

      expect(screen.queryByRole("group")).not.toBeInTheDocument();
    });

    it("renders no swatches when the variants were not expanded", () => {
      render(<ProductCard product={baseProduct} variant="listing" />);

      expect(screen.queryByRole("group")).not.toBeInTheDocument();
    });
  });
});

describe("getVariantSwatchStyle", () => {
  it("prefers the option value's image", () => {
    expect(
      getVariantSwatchStyle({
        color_code: "#ff0000",
        image_url: "https://example.com/swatch.png",
      }),
    ).toEqual({
      backgroundImage: 'url("https://example.com/swatch.png")',
      backgroundPosition: "center",
      backgroundSize: "cover",
    });
  });

  it("percent-encodes quotes so the URL cannot close the CSS string", () => {
    expect(
      getVariantSwatchStyle({
        color_code: null,
        image_url: 'https://example.com/a"b.png',
      })?.backgroundImage,
    ).toBe('url("https://example.com/a%22b.png")');
  });

  it("falls back to the colour code", () => {
    expect(
      getVariantSwatchStyle({ color_code: "#ff0000", image_url: null }),
    ).toEqual({ backgroundColor: "#ff0000" });
  });

  it("leaves the muted fill when there is neither", () => {
    expect(
      getVariantSwatchStyle({ color_code: null, image_url: null }),
    ).toBeUndefined();
  });
});
