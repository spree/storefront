import { connection } from "next/server";
import { Suspense } from "react";
import { routeParams } from "@/i18n/route-params";
import { getCompletedOrder } from "@/lib/data/checkout";
import {
  OrderPlacedContent,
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

async function lookUpOrder(cartId: string): Promise<ServerOrderLookup> {
  try {
    const order = await getCompletedOrder(cartId);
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
    <Suspense fallback={<OrderPlacedSkeleton />}>
      <OrderPlacedLoader params={params} />
    </Suspense>
  );
}
