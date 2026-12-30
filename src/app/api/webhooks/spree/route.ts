import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  createWebhookHandler,
  type WebhookHandlers,
} from "@/lib/spree/webhooks";
import {
  type CategoryEvent,
  handleCategoryChanged,
  handleCategoryProductsChanged,
} from "@/lib/webhooks/categories";
import {
  type CollectionEvent,
  handleCollectionChanged,
  handleCollectionProductsChanged,
} from "@/lib/webhooks/collections";
import {
  handleDataRequestConfirmation,
  handleEmailConfirmation,
  handleOrderCanceled,
  handleOrderFulfilled,
  handleOrderGroupCompleted,
  handleOrderPlaced,
  handlePasswordReset,
} from "@/lib/webhooks/handlers";
import {
  handleProductChanged,
  type ProductCatalogEvent,
} from "@/lib/webhooks/products";
import {
  handleSellerChanged,
  handleSellerVisibilityChanged,
  type SellerEvent,
} from "@/lib/webhooks/sellers";
import { handleStoreUpdated } from "@/lib/webhooks/store";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const webhookSecret = process.env.SPREE_WEBHOOK_SECRET;

  if (!webhookSecret) {
    return NextResponse.json(
      { error: "Webhook endpoint not configured" },
      { status: 503 },
    );
  }

  const handler = createWebhookHandler({
    secret: webhookSecret,
    handlers: {
      // Spree still emits the deprecated `order.completed` / `order.shipped`
      // aliases beside these. They are deliberately not handled here, so an
      // endpoint subscribed to both sends one email.
      "order.placed": handleOrderPlaced,
      // A split marketplace checkout places each child order silently and
      // sends one confirmation for the whole purchase from the group.
      "order_group.completed": handleOrderGroupCompleted,
      "order.canceled": handleOrderCanceled,
      "order.fulfilled": handleOrderFulfilled,
      "customer.password_reset_requested": handlePasswordReset,
      "customer.email_confirmation_requested": handleEmailConfirmation,
      "data_request.confirmation_requested": handleDataRequestConfirmation,
      // Catalog cache: keep search and listings in step with product status.
      "product.created": handleProductChanged,
      "product.updated": handleProductChanged,
      "product.deleted": handleProductChanged,
      "product.activated": handleProductChanged,
      "product.approved": handleProductChanged,
      "product.drafted": handleProductChanged,
      "product.archived": handleProductChanged,
      // Collections: the home hero and shelves, and collection pages.
      "collection.created": handleCollectionChanged,
      "collection.updated": handleCollectionChanged,
      "collection.deleted": handleCollectionChanged,
      "collection.published": handleCollectionChanged,
      "collection.unpublished": handleCollectionChanged,
      "product_collection.created": handleCollectionProductsChanged,
      "product_collection.deleted": handleCollectionProductsChanged,
      // Categories: navigation, category pages and listings, filters.
      "category.created": handleCategoryChanged,
      "category.updated": handleCategoryChanged,
      "category.deleted": handleCategoryChanged,
      "category.published": handleCategoryChanged,
      "category.unpublished": handleCategoryChanged,
      "product_category.created": handleCategoryProductsChanged,
      "product_category.deleted": handleCategoryProductsChanged,
      // Sellers: profiles, and every product page and listing they appear on.
      "seller.created": handleSellerChanged,
      "seller.updated": handleSellerVisibilityChanged,
      "seller.deleted": handleSellerVisibilityChanged,
      "seller.approved": handleSellerVisibilityChanged,
      "seller.suspended": handleSellerVisibilityChanged,
      "seller.rejected": handleSellerVisibilityChanged,
      // Store settings: name, SEO metadata, logo, social accounts.
      "store.updated": handleStoreUpdated,
    } satisfies Record<
      ProductCatalogEvent | CollectionEvent | CategoryEvent | SellerEvent,
      unknown
    > &
      WebhookHandlers,
  });

  return handler(request);
}
