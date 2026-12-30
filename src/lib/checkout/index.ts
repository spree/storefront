// What checkout decides from the cart alone. Pure functions, so any checkout
// page, and a browser agent's tools, ask the same questions the same way.

export type { CheckoutOrderFields } from "./order-fields";
export {
  asksForPurchaseOrder,
  billingFollowsShipping,
  type CompanyObstacle,
  canPlaceOrder,
  cartItemsFingerprint,
  companyObstacle,
  deliveryChanged,
  hasPayableTotal,
  isCheckoutComplete,
  isCompanyRefusal,
  isDigitalOnly,
  missingRequirements,
  refusalCode,
  requirementMessages,
  requirementsBeforePayment,
  requirementsForStep,
  shipsToOtherCompany,
  walletCanMeetRequirements,
} from "./rules";
