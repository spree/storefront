import type { Order, OrderGroup, RequestOptions } from "@spree/sdk";
import type { getClient } from "@/lib/spree";
import { PURCHASE_EXPAND } from "@/lib/utils/purchase";

/**
 * Completes a cart, answering with what the confirmation shows. The SDK's
 * `carts.complete` takes no `expand`, so this goes through `client.request`.
 */
export function requestCartCompletion(
  client: ReturnType<typeof getClient>,
  cartId: string,
  options: RequestOptions,
): Promise<Order | OrderGroup> {
  return client.request("POST", `/carts/${cartId}/complete`, {
    ...options,
    params: { expand: PURCHASE_EXPAND.join(",") },
  });
}
