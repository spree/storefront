import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  createWebhookHandler,
  type WebhookHandlers,
} from "@/lib/spree/webhooks";
import {
  type CollectionEvent,
  handleCollectionProductsChanged,
  handleCollectionPublicationChanged,
} from "@/lib/webhooks/collections";
import {
  handleDataRequestConfirmation,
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
      "collection.published": handleCollectionPublicationChanged,
      "collection.unpublished": handleCollectionPublicationChanged,
      "product_collection.created": handleCollectionProductsChanged,
      "product_collection.deleted": handleCollectionProductsChanged,
      // Store settings: name, SEO metadata, logo, social accounts.
      "store.updated": handleStoreUpdated,
    } satisfies Record<ProductCatalogEvent | CollectionEvent, unknown> &
      WebhookHandlers,
  });

  return handler(request);
}
