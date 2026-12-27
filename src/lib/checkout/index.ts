// What checkout decides from the cart alone. Pure functions, so any checkout
// page, and a browser agent's tools, ask the same questions the same way.

export {
  awaitsShopperFields,
  type CheckoutOrderFields,
  type CustomFieldEntry,
  type CustomFieldValue,
  fromDateTimeLocal,
  isFillableField,
  isFilled,
  toApiValue,
  toDateTimeLocal,
  toFieldValue,
  valueSignature,
} from "./order-fields";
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
  requirementsForStep,
} from "./rules";
