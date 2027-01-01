import type { CountryCode, LocaleCode, Product } from "@spree/sdk";
import {
  PRODUCT_CARD_FIELDS,
  PRODUCT_CARD_SWATCH_EXPAND,
} from "@/lib/data/cached";
import { cachedListProducts, getProducts } from "@/lib/data/products";
import { getLiveAccessToken } from "@/lib/spree";
import {
  RELATED_PRODUCTS_LIMIT,
  selectRelatedProducts,
} from "@/lib/utils/product-card";

/**
 * Other products from a category, without the product itself, as product
 * cards show them. The catalog is the shopper's own: the request carries
 * their token, as every product list does. A Route Handler, where the proxy
 * does not set the market, passes it.
 */
export async function getRelatedProducts({
  categoryId,
  productId,
  market,
}: {
  categoryId: string;
  productId: string;
  market?: { country: CountryCode; locale: LocaleCode };
}): Promise<Product[]> {
  const params = {
    in_category: categoryId,
    // One extra, since the current product may be among them.
    limit: RELATED_PRODUCTS_LIMIT + 1,
    fields: PRODUCT_CARD_FIELDS,
    expand: PRODUCT_CARD_SWATCH_EXPAND,
  };
  const response = market
    ? await cachedListProducts(params, market, await getLiveAccessToken())
    : await getProducts(params);
  return selectRelatedProducts({
    currentProductId: productId,
    limit: RELATED_PRODUCTS_LIMIT,
    products: response.data,
  });
}
