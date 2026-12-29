// What checkout decides from the cart alone. Pure functions, so any checkout
// page, and a browser agent's tools, ask the same questions the same way.

export type { CheckoutOrderFields } from "./order-fields";
export {
  asksForPurchaseOrder,
  billingFollowsShipping,
  canPlaceOrder,
  cartItemsFingerprint,
  deliveryChanged,
  hasPayableTotal,
  isCheckoutComplete,
  isDigitalOnly,
  missingRequirements,
  requirementMessages,
  requirementsBeforePayment,
  requirementsForStep,
  walletCanMeetRequirements,
} from "./rules";
