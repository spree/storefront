import { connection } from "next/server";
import { Suspense } from "react";
import { routeParams } from "@/i18n/route-params";
import { resolveSurfaceForCart } from "@/lib/data/checkout";
import { getOrder } from "@/lib/data/orders";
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
 */
async function lookUpOrder(cartId: string): Promise<ServerOrderLookup> {
  try {
    const order = await getOrder(
      cartId,
      undefined,
      await resolveSurfaceForCart(cartId),
    );
    return order ? { status: "found", order } : { status: "orderNotFound" };
  } catch {
    return { status: "failedToLoad" };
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
