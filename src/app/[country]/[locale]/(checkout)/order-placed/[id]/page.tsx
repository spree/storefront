import { SpreeError } from "@spree/sdk";
import { connection } from "next/server";
import { Suspense } from "react";
import { routeParams } from "@/i18n/route-params";
import { resolveSurfaceForCart } from "@/lib/data/checkout";
import { getCartOptions, getClientForSurface } from "@/lib/spree";
import { PURCHASE_EXPAND } from "@/lib/utils/purchase";
import {
  OrderPlacedContent,
  OrderPlacedFrame,
  OrderPlacedSkeleton,
  type ServerOrderLookup,
} from "./OrderPlacedContent";

interface OrderPlacedPageProps {
  params: Promise<{
    id: string;
    country: string;
    locale: string;
  }>;
}

/**
 * Reads the order the checkout became. Only reads: the replay of an
 * already-completed checkout that `getCompletedOrder` can fall back to stays a
 * browser action, so rendering this page never calls the completion endpoint.
 * Asks the API directly rather than through `getOrder`, which answers null for
 * any error: here a 404 is "not found" and anything else "failed to load".
 */
async function lookUpOrder(cartId: string): Promise<ServerOrderLookup> {
  try {
    const surface = await resolveSurfaceForCart(cartId);
    const order = await getClientForSurface(surface).orders.get(
      cartId,
      { expand: PURCHASE_EXPAND },
      await getCartOptions(surface, cartId),
    );
    return { status: "found", order };
  } catch (error) {
    return error instanceof SpreeError && error.status === 404
      ? { status: "orderNotFound" }
      : { status: "failedToLoad" };
  }
}

async function OrderPlacedLoader({ params }: OrderPlacedPageProps) {
  await connection();
  const { id: cartId } = routeParams(await params);

  return (
    <OrderPlacedContent cartId={cartId} lookup={await lookUpOrder(cartId)} />
  );
}

export default function OrderPlacedPage({ params }: OrderPlacedPageProps) {
  return (
    <OrderPlacedFrame>
      <Suspense fallback={<OrderPlacedSkeleton />}>
        <OrderPlacedLoader params={params} />
      </Suspense>
    </OrderPlacedFrame>
  );
}
