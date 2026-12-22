import type { Collection } from "@spree/sdk";
import { revalidateTag } from "next/cache";

/**
 * Collection events that change what the storefront shows: the home hero and
 * shelves, the collections list and each collection's page and products.
 * Spree announces a collection being created, changed or deleted, going live
 * on a channel or coming down, and a product joining or leaving it. The
 * webhook endpoint must be subscribed to these events; storefront sync in
 * Spree Admin subscribes to them for you.
 */
export const COLLECTION_EVENTS = [
  "collection.created",
  "collection.updated",
  "collection.deleted",
  "collection.published",
  "collection.unpublished",
  "product_collection.created",
  "product_collection.deleted",
] as const;

export type CollectionEvent = (typeof COLLECTION_EVENTS)[number];

/** A collection that left a channel must not be served on the next request. */
const EXPIRE_NOW = { expire: 0 };

/**
 * A collection was created, changed, deleted, published or unpublished:
 * expire every collection list (home hero and shelves) and the collection's
 * own entries, keyed by ID or permalink as the pages look them up, with its
 * filters, whose default sort is the collection's sort order.
 */
export async function handleCollectionChanged(event: {
  data: Pick<Collection, "id" | "permalink">;
}): Promise<void> {
  const { id, permalink } = event.data;
  for (const tag of [
    "collections",
    `collection:${id}`,
    ...(permalink ? [`collection:${permalink}`] : []),
    `collection-products:${id}`,
    `collection-filters:${id}`,
  ]) {
    revalidateTag(tag, EXPIRE_NOW);
  }
}

/**
 * A product joined or left a collection: expire the collection's product
 * list and filter counts, and the collection lists, whose product counts
 * decide which shelves the home page shows.
 */
export async function handleCollectionProductsChanged(event: {
  data: { collection_id: string };
}): Promise<void> {
  for (const tag of [
    "collections",
    `collection-products:${event.data.collection_id}`,
    `collection-filters:${event.data.collection_id}`,
  ]) {
    revalidateTag(tag, EXPIRE_NOW);
  }
}
