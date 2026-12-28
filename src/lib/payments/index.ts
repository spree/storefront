import { publicPreference } from "./public-preference";
import type { GatewayMethod, PaymentGateway } from "./types";

export type {
  ApprovalOutcome,
  BillingDetails,
  ExpressCheckoutButtonProps,
  GatewayFormHandle,
  GatewayFormProps,
  GatewayMethod,
  GatewayModule,
  PaymentGateway,
  PaymentResult,
  SavedCardPayment,
} from "./types";

/** Every gateway. This file is in checkout's bundle; `load` keeps each out. */
export const gateways: PaymentGateway[] = [
  {
    id: "stripe",
    types: ["stripe"],
    isConfigured: (method) =>
      publicPreference(method, "publishable_key") !== undefined,
    expressCheckout: true,
    savedCardSessionData: (cardId) => ({ stripe_payment_method_id: cardId }),
    testCard: "4242 4242 4242 4242",
    // biome-ignore lint/style/noRestrictedImports: the one place a gateway loads from
    load: () => import("./stripe"),
  },
  {
    id: "adyen",
    types: ["adyen"],
    completesOnApproval: true,
    // biome-ignore lint/style/noRestrictedImports: the one place a gateway loads from
    load: () => import("./adyen"),
  },
  {
    id: "paypal",
    types: ["paypal_checkout"],
    completesOnApproval: true,
    approvesInWindow: true,
    // biome-ignore lint/style/noRestrictedImports: the one place a gateway loads from
    load: () => import("./paypal"),
  },
];

/**
 * The gateway that takes a method's payments. Undefined when none handles its
 * type, or when Spree sent the method without what its gateway needs.
 */
export function gatewayForMethod(
  method: GatewayMethod | null | undefined,
): PaymentGateway | undefined {
  if (!method) return undefined;
  const gateway = gateways.find(({ types }) => types.includes(method.type));
  return gateway?.isConfigured?.(method) === false ? undefined : gateway;
}

/** The gateway of the first method that has wallet buttons to offer. */
export function expressCheckoutGateway(
  methods: GatewayMethod[] | null | undefined,
): PaymentGateway | undefined {
  return methods
    ?.map(gatewayForMethod)
    .find((gateway) => gateway?.expressCheckout);
}
