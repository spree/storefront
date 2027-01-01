import type { Product } from "@spree/sdk";
import { NextResponse } from "next/server";
import { resolveSupportedLocale } from "@/i18n/locales";
import { toCountryCode } from "@/lib/codes";
import { getRelatedProducts } from "@/lib/data/related-products";
import { isCatalogClosedToVisitor } from "@/lib/data/storefront-access";
import { getLiveAccessToken } from "@/lib/spree";
import {
  isRelatedProductsId,
  RELATED_PRODUCTS_MAX_AGE,
} from "@/lib/utils/related-products";

/**
 * Related products for the category a product card was listed in, which the
 * product page learns only in the browser. A GET Route Handler rather than a
 * Server Action, so it does not queue the shopper's cart actions behind it.
 * Country and locale come from the query string (the proxy does not run on
 * `/api`).
 *
 * Signed-in customers get their own catalogs and prices, so their responses
 * are never stored. Guest responses are cached privately and vary on the
 * cookie, as `/api/search` does.
 */
export async function GET(
  request: Request,
): Promise<NextResponse<{ products: Product[] } | { error: string }>> {
  const { searchParams } = new URL(request.url);
  const categoryId = searchParams.get("category_id") ?? "";
  const productId = searchParams.get("product_id") ?? "";
  const country = toCountryCode(searchParams.get("country"));
  const locale = resolveSupportedLocale(searchParams.get("locale") ?? "");

  if (
    !country ||
    !locale ||
    !isRelatedProductsId(categoryId) ||
    !isRelatedProductsId(productId)
  ) {
    return NextResponse.json(
      { error: "category_id, product_id, country and locale are required" },
      { status: 400 },
    );
  }

  // The proxy does not run here to send a guest to the sign-in page.
  if (await isCatalogClosedToVisitor()) {
    return NextResponse.json(
      { products: [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let products: Product[];
  try {
    products = await getRelatedProducts({
      categoryId,
      productId,
      market: { country, locale },
    });
  } catch (error) {
    console.error("Related products request failed:", error);
    return NextResponse.json(
      { error: "related products are unavailable" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
  const customerToken = await getLiveAccessToken();

  return NextResponse.json(
    { products },
    {
      headers: {
        "Cache-Control": customerToken
          ? "private, no-store"
          : `private, max-age=${RELATED_PRODUCTS_MAX_AGE}`,
        Vary: "Cookie",
      },
    },
  );
}
