import type { Product } from "@spree/sdk";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type CommerceEventType, track } from "@/lib/analytics";
import { PRODUCT_PAGE_EXPAND } from "@/lib/data/cached";
import { getRelatedProducts } from "@/lib/data/related-products";
import { saveProductCardContext } from "@/lib/utils/product-card-context";
import { ProductDetails } from "./ProductDetails";

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string, values?: object) =>
    namespace === "priceBreaks" && values
      ? `${key} ${JSON.stringify(values)}`
      : key,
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

const cart = vi.hoisted(() => ({
  addItem: vi.fn(),
  cartKnown: true,
  cart: null as {
    company_id?: string | null;
    items: { id: string; variant_id: string; quantity: number }[];
  } | null,
}));

vi.mock("@/contexts/CartContext", () => ({
  useCart: () => cart,
}));

vi.mock("@/contexts/StoreContext", () => ({
  useStore: () => ({ currency: "USD" }),
}));

vi.mock("@/components/products/HiddenPriceNotice", () => ({
  HiddenPriceNotice: () => null,
}));

vi.mock("@/components/products/HiddenPricePrompt", () => ({
  HiddenPricePrompt: () => null,
}));

vi.mock("@/lib/analytics", () => ({ track: vi.fn() }));

vi.mock("@/lib/data/related-products", () => ({
  getRelatedProducts: vi.fn().mockResolvedValue([]),
}));

/** The events of one type the page sent, in order. */
function tracked(type: CommerceEventType) {
  return vi
    .mocked(track)
    .mock.calls.map(([event]) => event)
    .filter((event) => event.type === type);
}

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
  // A variant picked in one test is kept in the history entry, which every
  // test shares; a product card's context lives in session storage.
  afterEach(() => {
    window.sessionStorage.clear();
    window.history.replaceState(null, "");
  });

  it("tracks one view per product, not per product object", () => {
    vi.mocked(track).mockClear();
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
    expect(tracked("product_viewed")).toHaveLength(1);

    rerender(
      <ProductDetails
        product={{ ...productWithoutCustomVariants, id: "product-2" }}
        basePath="/us/en"
      />,
    );
    expect(tracked("product_viewed")).toHaveLength(2);
  });

  it("reports an added product once the item is in the cart", async () => {
    vi.mocked(track).mockClear();
    cart.addItem.mockResolvedValueOnce(true);
    render(
      <ProductDetails
        product={productWithoutCustomVariants}
        basePath="/us/en"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /addToCart/ }));

    await waitFor(() =>
      expect(tracked("product_added_to_cart")).toHaveLength(1),
    );
  });

  it("reports nothing when the add fails", async () => {
    vi.mocked(track).mockClear();
    cart.addItem.mockClear();
    cart.addItem.mockResolvedValueOnce(false);
    render(
      <ProductDetails
        product={productWithoutCustomVariants}
        basePath="/us/en"
      />,
    );

    // Resolves after the failed add has been handled.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /addToCart/ }));
    });
    expect(cart.addItem).toHaveBeenCalled();
    expect(tracked("product_added_to_cart")).toEqual([]);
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
    render(
      <ProductDetails
        product={
          {
            ...productWithoutCustomVariants,
            purchasable: false,
            price: null,
            pricing_access: "login_required",
          } as unknown as Product
        }
        basePath="/us/en"
      />,
    );

    expect(screen.getByText("inStock")).toBeInTheDocument();
  });

  describe("opened from a product card", () => {
    const sized = (id: string, sku: string) => ({
      ...productWithoutCustomVariants.default_variant,
      id,
      sku,
      options_text: `Size: ${sku}`,
    });
    const small = sized("variant-s", "S");
    const product = {
      ...productWithoutCustomVariants,
      default_variant_id: "variant-s",
      default_variant: small,
      variants: [small, sized("variant-m", "M")],
    } as Product;
    const alternatives = { ctg_sale: <nav>Sale trail</nav> };

    it("shows the card's variant and the category it was listed in", () => {
      vi.mocked(getRelatedProducts).mockClear();
      vi.mocked(track).mockClear();
      saveProductCardContext({
        productId: product.id,
        variantId: "variant-m",
        categoryId: "ctg_sale",
      });
      render(
        <ProductDetails
          product={product}
          basePath="/us/en"
          initialVariantId="variant-s"
          breadcrumbs={<nav>Default trail</nav>}
          relatedProducts={<section>Default neighbours</section>}
          categoryBreadcrumbs={alternatives}
        />,
      );

      expect(screen.getByText("Size: M")).toBeInTheDocument();
      expect(screen.getByText("Sale trail")).toBeInTheDocument();
      expect(screen.queryByText("Default trail")).not.toBeInTheDocument();
      expect(screen.queryByText("Default neighbours")).not.toBeInTheDocument();
      expect(getRelatedProducts).toHaveBeenCalledWith({
        categoryId: "ctg_sale",
        productId: product.id,
      });
      expect(tracked("product_viewed")).toEqual([
        expect.objectContaining({
          variant: expect.objectContaining({ id: "variant-m" }),
        }),
      ]);
    });

    it("shows the defaults without a card's context", () => {
      render(
        <ProductDetails
          product={product}
          basePath="/us/en"
          initialVariantId="variant-s"
          breadcrumbs={<nav>Default trail</nav>}
          categoryBreadcrumbs={alternatives}
        />,
      );

      expect(screen.getByText("Size: S")).toBeInTheDocument();
      expect(screen.getByText("Default trail")).toBeInTheDocument();
    });

    it("ignores a card's context for another product", () => {
      saveProductCardContext({
        productId: "product-2",
        variantId: "variant-m",
        categoryId: "ctg_sale",
      });
      render(
        <ProductDetails
          product={product}
          basePath="/us/en"
          initialVariantId="variant-s"
          breadcrumbs={<nav>Default trail</nav>}
          categoryBreadcrumbs={alternatives}
        />,
      );

      expect(screen.getByText("Size: S")).toBeInTheDocument();
      expect(screen.getByText("Default trail")).toBeInTheDocument();
    });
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

    it("reports the linked variant in the view event", () => {
      vi.mocked(track).mockClear();
      render(
        <ProductDetails
          product={{ ...product, default_variant_id: "variant-s" } as Product}
          basePath="/us/en"
          initialVariantId="variant-m"
        />,
      );

      expect(tracked("product_viewed")).toEqual([
        expect.objectContaining({
          variant: expect.objectContaining({ id: "variant-m" }),
          currency: "USD",
          basePath: "/us/en",
        }),
      ]);
    });

    it("reports the product in the view event without a link", () => {
      vi.mocked(track).mockClear();
      render(
        <ProductDetails
          product={{ ...product, default_variant_id: "variant-s" } as Product}
          basePath="/us/en"
        />,
      );

      expect(tracked("product_viewed")).toEqual([
        expect.objectContaining({ variant: null, currency: "USD" }),
      ]);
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

  describe("with order minimums and multiples", () => {
    const sized = (id: string, minimum: number, multiple: number) => ({
      ...productWithoutCustomVariants.default_variant,
      id,
      options_text: `Size: ${id}`,
      minimum_order_quantity: minimum,
      order_multiple: multiple,
      option_values: [
        {
          id: `value-${id}`,
          option_type_id: "size",
          name: id,
          label: id,
          position: 1,
        },
      ],
    });
    const product = {
      ...productWithoutCustomVariants,
      default_variant: sized("S", 48, 24),
      default_variant_id: "S",
      variants: [sized("S", 48, 24), sized("M", 1, 1), sized("L", 50, 24)],
      option_types: [{ id: "size", name: "size", label: "Size", position: 1 }],
    } as unknown as Product;

    const quantity = () => screen.getByRole("textbox", { name: "quantity" });
    const press = (name: string) =>
      fireEvent.click(screen.getByRole("button", { name }));

    async function addToCart() {
      cart.addItem.mockReset().mockResolvedValueOnce(true);
      await act(async () => press("addToCart"));
      return cart.addItem.mock.calls[0];
    }

    it("starts at the lowest quantity and steps by the multiple", async () => {
      render(<ProductDetails product={product} basePath="/us/en" />);
      expect(quantity()).toHaveValue("48");
      expect(
        screen.getByRole("button", { name: "decreaseQuantity" }),
      ).toBeDisabled();

      press("increaseQuantity");
      expect(await addToCart()).toEqual(["S", 72, undefined]);
    });

    it("follows the selected variant", () => {
      render(<ProductDetails product={product} basePath="/us/en" />);
      expect(screen.getByText("minimumAndMultiple")).toBeInTheDocument();

      press("M");
      expect(quantity()).toHaveValue("1");
      expect(screen.queryByText("minimumAndMultiple")).not.toBeInTheDocument();

      press("L");
      expect(quantity()).toHaveValue("50");
    });

    it("only offers what the cart's units can be joined by", async () => {
      cart.cart = { items: [{ id: "li", variant_id: "L", quantity: 50 }] };
      try {
        render(
          <ProductDetails
            product={product}
            basePath="/us/en"
            initialVariantId="L"
          />,
        );
        expect(screen.getByText("inCart")).toBeInTheDocument();
        // The cart meets the minimum of 50 already, so 24 more makes 74.
        expect(quantity()).toHaveValue("24");
        expect(await addToCart()).toEqual(["L", 24, undefined]);
      } finally {
        cart.cart = null;
      }
    });

    it("follows a product that comes back with other terms", () => {
      const { rerender } = render(
        <ProductDetails product={product} basePath="/us/en" />,
      );
      press("L");
      const refreshed = {
        ...product,
        variants: [sized("S", 48, 24), sized("M", 1, 1), sized("L", 60, 10)],
      } as unknown as Product;
      rerender(<ProductDetails product={refreshed} basePath="/us/en" />);

      expect(quantity()).toHaveValue("60");
    });

    it("tells the shopper about a typed quantity it changed", () => {
      render(<ProductDetails product={product} basePath="/us/en" />);
      fireEvent.change(quantity(), { target: { value: "50" } });
      fireEvent.blur(quantity());

      expect(quantity()).toHaveValue("72");
      expect(screen.getByRole("status")).toHaveTextContent("corrected");
      press("M");
      press("S");
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
    });
  });

  describe("with price breaks", () => {
    const priced = (terms: object = {}, extra: object = {}) =>
      ({
        ...productWithoutCustomVariants,
        default_variant: {
          ...productWithoutCustomVariants.default_variant,
          price_breaks: [
            { min_quantity: 24, amount: "18.00", currency: "USD" },
            { min_quantity: 48, amount: "16.00", currency: "USD" },
          ],
          ...terms,
        },
        ...extra,
      }) as unknown as Product;
    const show = (product: Product) =>
      render(<ProductDetails product={product} basePath="/us/en" />);
    const choose = (quantity: string) => {
      const input = screen.getByRole("textbox", { name: "quantity" });
      fireEvent.change(input, { target: { value: quantity } });
      fireEvent.blur(input);
    };
    const rows = () =>
      screen.getAllByRole("row").map((row) => row.textContent?.trim());
    const marked = () =>
      screen
        .getAllByRole("row")
        .filter((row) => row.getAttribute("aria-current") === "true")
        .map((row) => row.textContent?.trim());

    afterEach(() => {
      cart.cart = null;
      cart.cartKnown = true;
    });

    it("lists them and marks the one the quantity reaches", () => {
      show(priced());
      expect(rows()).toEqual([
        'from {"quantity":24}each {"price":"$18.00"}',
        'from {"quantity":48}each {"price":"$16.00"}',
      ]);
      expect(marked()).toEqual([]);
      choose("30");
      expect(marked()).toEqual([rows()[0]]);
      choose("48");
      expect(marked()).toEqual([rows()[1]]);
    });

    it("starts at the variant's minimum", () => {
      show(priced({ minimum_order_quantity: 48, order_multiple: 24 }));
      expect(rows()).toEqual(['from {"quantity":48}each {"price":"$16.00"}']);
      expect(marked()).toEqual(rows());
    });

    it("counts the cart line the quantity joins, and says so", () => {
      cart.cart = {
        items: [{ id: "li", variant_id: "variant-master", quantity: 20 }],
      };
      show(priced());
      expect(marked()).toEqual([]);
      choose("4");
      expect(marked()).toEqual([rows()[0]]);
      expect(screen.getByText('inCart {"count":20}')).toBeVisible();
    });

    it.each([
      [null, 2],
      ["co_own", 2],
      ["co_division", 0],
    ])("in a cart for company %s lists %i", (company_id, count) => {
      cart.cart = { company_id, items: [] };
      render(
        <ProductDetails
          product={priced()}
          basePath="/us/en"
          priceBreaksCompanyId="co_own"
        />,
      );
      expect(screen.queryAllByRole("row")).toHaveLength(count);
    });

    it("shows none while the cart is not known, which may be another company's", () => {
      cart.cartKnown = false;
      show(priced());
      expect(screen.queryByRole("table")).toBeNull();
    });

    it("leaves other gift cards out: each recipient has a line", () => {
      cart.cart = {
        items: [{ id: "li", variant_id: "variant-master", quantity: 24 }],
      };
      show(priced({}, { gift_card: true }));
      expect(marked()).toEqual([]);
    });

    it.each([null, [], undefined])("shows no table for %j", (price_breaks) => {
      show(priced({ price_breaks }));
      expect(screen.queryByRole("table")).toBeNull();
    });
  });
});
