import {
  formatMoney,
  type LocaleCode,
  type Product,
  type Variant,
} from "@spree/sdk";

/** A variant a buyer can pick, with what tells it apart from the others. */
export interface VariantSuggestion {
  variantId: string;
  productName: string;
  /** The variant's options ("Matte Black"), absent when it has none. */
  optionsText?: string;
  sku: string;
  displayPrice?: string;
  purchasable: boolean;
  minimum_order_quantity: number;
  order_multiple: number;
}

/** The variant an SKU names, or why it names none. */
export type SkuMatch =
  | { found: true; variant: VariantSuggestion }
  | { found: false; reason: "unknown" | "ambiguous" };

export function toVariantSuggestion(
  product: Pick<Product, "name">,
  variant: Variant,
  locale: LocaleCode | undefined,
): VariantSuggestion {
  const { price } = variant;
  return {
    variantId: variant.id,
    productName: product.name,
    optionsText: variant.options_text || undefined,
    sku: variant.sku ?? "",
    displayPrice:
      price?.amount && price.currency
        ? formatMoney(price.amount, price.currency, locale, { unitPrice: true })
        : undefined,
    purchasable: variant.purchasable,
    minimum_order_quantity: variant.minimum_order_quantity,
    order_multiple: variant.order_multiple,
  };
}

/** Every variant with an SKU, so each colour and size can be picked. */
export function variantSuggestions(
  products: Product[],
  locale: LocaleCode | undefined,
): VariantSuggestion[] {
  return products.flatMap((product) =>
    (product.variants ?? [])
      .filter((variant) => variant.sku)
      .map((variant) => toVariantSuggestion(product, variant, locale)),
  );
}

/**
 * Finds an SKU among search results, which also hold partial matches. Spree
 * compares SKUs without case. Two sellers may use the same SKU, and then the
 * buyer has to say which product they mean.
 */
export function matchSku(
  sku: string,
  candidates: VariantSuggestion[],
): SkuMatch {
  const wanted = sku.trim().toLowerCase();
  const matches = candidates.filter(
    (candidate) => candidate.sku.toLowerCase() === wanted,
  );
  if (matches.length === 0) return { found: false, reason: "unknown" };
  if (matches.length > 1) return { found: false, reason: "ambiguous" };
  return { found: true, variant: matches[0] };
}
