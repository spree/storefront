import {
  type CustomField,
  compareMoney,
  type Price,
  type Product,
  type Variant,
} from "@spree/sdk";

// The catalog rules the page and its JSON-LD and Markdown must agree on.
// The storefront app re-exports them, so its pages read the same rules.

/** Custom field types whose value is plain text. */
const TEXT_FIELD_TYPES = new Set<string>(["short_text", "long_text"]);

/**
 * The text of the custom field named `name` in any namespace (`custom.name`,
 * `details.name`), preferring `custom.name`. Null unless the value is
 * non-blank plain text.
 */
export function customFieldText(
  fields:
    | readonly Pick<CustomField, "key" | "field_type" | "value">[]
    | undefined,
  name: string,
): string | null {
  const matches = (fields ?? []).flatMap((field) => {
    const value =
      field.key.split(".").pop() === name &&
      TEXT_FIELD_TYPES.has(field.field_type) &&
      typeof field.value === "string"
        ? field.value.trim()
        : "";
    return value ? [{ key: field.key, value }] : [];
  });
  return (
    (matches.find(({ key }) => key === `custom.${name}`) ?? matches[0])
      ?.value ?? null
  );
}

/**
 * The amount to show struck through beside a reduced price: the price before
 * a price list took effect, or else the compare-at price. Null when the price
 * is not reduced, or when prices are hidden.
 */
export function strikethroughAmount(
  price: Price | null | undefined,
  originalPrice: Price | null | undefined,
): string | null {
  const amount = price?.amount;
  if (!amount) return null;

  if (originalPrice?.amount && compareMoney(amount, originalPrice.amount) < 0) {
    return originalPrice.amount;
  }
  if (
    price.compare_at_amount &&
    compareMoney(amount, price.compare_at_amount) < 0
  ) {
    return price.compare_at_amount;
  }
  return null;
}

/**
 * The variant a product page shows first: the one a `?variant=` link asks
 * for when the product has it, even out of stock (the link names it, and
 * the page shows it as out of stock), else the default variant, else the first one that can be bought, else the first one. The
 * page's price, SKU and stock read from it until the shopper picks another.
 */
export function initialVariant(
  product: Pick<Product, "default_variant" | "variants">,
  requestedId?: string | null,
): Variant | null {
  const variants = (product.variants ?? []).filter(Boolean);
  const requested = requestedId
    ? [...variants, product.default_variant].find(
        (variant) => variant?.id === requestedId,
      )
    : undefined;
  return (
    requested ??
    product.default_variant ??
    variants.find((variant) => variant.purchasable) ??
    variants[0] ??
    null
  );
}
