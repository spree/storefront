"use server";

import type { Product } from "@spree/sdk";
import {
  PRODUCT_CARD_FIELDS,
  PRODUCT_CARD_SWATCH_EXPAND,
} from "@/lib/data/cached";
import { getProducts } from "@/lib/data/products";
import {
  RELATED_PRODUCTS_LIMIT,
  selectRelatedProducts,
} from "@/lib/utils/product-card";

/**
 * Other products from a category, without the product itself, as product
 * cards show them. The catalog is the shopper's own: the request carries
 * their token, as every product list does.
 */
export async function getRelatedProducts({
  categoryId,
  productId,
}: {
  categoryId: string;
  productId: string;
}): Promise<Product[]> {
  // One extra, since the current product may be among them.
  const response = await getProducts({
    in_category: String(categoryId),
    limit: RELATED_PRODUCTS_LIMIT + 1,
    fields: PRODUCT_CARD_FIELDS,
    expand: PRODUCT_CARD_SWATCH_EXPAND,
  });
  return selectRelatedProducts({
    currentProductId: String(productId),
    limit: RELATED_PRODUCTS_LIMIT,
    products: response.data,
  });
}
