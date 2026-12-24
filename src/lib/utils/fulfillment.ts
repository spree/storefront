import type { Fulfillment } from "@spree/sdk";

/**
 * Whether every delivery the cart holds is a digital one, so checkout has no
 * shipping address or delivery method to ask for. Read from the cart's own
 * fulfillments, which the backend proposes for a digital-only cart without
 * any address. A cart with none yet is not treated as digital: until the
 * backend has proposed its deliveries, the address form stays in place.
 * A canceled fulfillment delivers nothing, so it has no say.
 */
export function isDigitalOnly(fulfillments: Fulfillment[] | null | undefined) {
  const live = (fulfillments ?? []).filter((f) => f.status !== "canceled");
  return live.length > 0 && live.every((f) => f.fulfillment_type === "digital");
}
