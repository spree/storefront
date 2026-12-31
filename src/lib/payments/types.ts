import type { Address, Cart, CurrencyCode, PaymentMethod } from "@spree/sdk";
import type { ComponentType } from "react";

/** What a gateway may read of a payment method before its code loads. */
export type GatewayMethod = Pick<PaymentMethod, "type" | "public_preferences">;

/**
 * A payment gateway, as checkout knows it before downloading its code. Keep
 * SDK imports out of here: everything a gateway ships sits behind `load`.
 */
export interface PaymentGateway {
  id: string;
  /** The Spree payment method types it handles. */
  types: string[];
  /**
   * Whether Spree sent what the gateway needs, such as Stripe's publishable
   * key. A method without it shows as unavailable and takes no payment.
   */
  isConfigured?: (method: GatewayMethod) => boolean;
  /** Whether the module has an `ExpressButton`, so its place can be held. */
  expressCheckout?: boolean;
  /**
   * Set when the gateway charges cards saved in Spree, which checkout then
   * lists above the form. Returns what the payment session is told about the
   * chosen one. The module has a `confirmSavedCard` too.
   */
  savedCardSessionData?: (cardId: string) => Record<string, unknown>;
  /**
   * Set when paying ends in the form's `onApproved`, which places the order.
   * Pay now then only starts the payment and never completes the order.
   */
  completesOnApproval?: boolean;
  /**
   * Set when the shopper approves an amount shown in the gateway's own
   * window. The form calls `onOpen` as it opens, and checkout refuses an
   * approval unless the session has stayed the same since.
   */
  approvesInWindow?: boolean;
  /** Demo only: the test card number shown above the form. */
  testCard?: string;
  /** Downloads the gateway's code. Called once the shopper can use it. */
  load: () => Promise<GatewayModule>;
}

/** What a gateway's folder exports. */
export interface GatewayModule {
  /** The payment form, shown once the payment session is open. */
  Form: ComponentType<GatewayFormProps>;
  /** Pays with a card saved in Spree. No form is on the page then. */
  confirmSavedCard?: (payment: SavedCardPayment) => Promise<PaymentResult>;
  /** The wallet buttons shown above checkout and in the cart. */
  ExpressButton?: ComponentType<ExpressCheckoutButtonProps>;
}

export interface GatewayFormProps {
  method: PaymentMethod;
  /**
   * The payment session's `external_data`, with its `external_id` added as
   * `_external_id`. New data can arrive for a mounted form, so key the SDK's
   * own component by the part it cannot change in place.
   */
  sessionData: Record<string, unknown>;
  /** Called with the handle once the form can take a payment. */
  onReady: (handle: GatewayFormHandle) => void;

  // Checkout passes the rest to every form; one uses only what its SDK needs.

  /** What the cart has left to pay, as Spree's decimal string. */
  amountDue: string | null;
  currency: CurrencyCode;
  /**
   * Updates the payment session with `external_data` once it holds the latest
   * amount, and resolves to the `external_data` Spree answers with. For an SDK
   * whose session Spree must make payable first. Rejects with a message for
   * the shopper when the payment must not go on.
   */
  onBeforeSubmit: (
    externalData: Record<string, unknown>,
  ) => Promise<Record<string, unknown> | null | undefined>;
  /**
   * Called as the gateway's own window opens on the payment session, before
   * the shopper sees it. For gateways with `approvesInWindow`.
   */
  onOpen: () => void;
  /**
   * Places the order for a payment the shopper approved in the SDK. For
   * gateways with `completesOnApproval`.
   *
   * @param sessionResult the SDK's proof of the result, for Spree to verify
   */
  onApproved: (sessionResult?: string) => Promise<ApprovalOutcome>;
  /**
   * Called when an attempt the SDK took over ends without a payment:
   * `invalid` for fields it refused to submit, `ended` for a refusal or error
   * after which the session may no longer be payable.
   */
  onFailed: (reason: "invalid" | "ended") => void;
  /**
   * Called with true when the form shows a step the shopper must complete in
   * it, such as a 3-D Secure challenge, and with false when it is over.
   * Checkout is locked while a payment is processing.
   */
  onShopperAction?: (shown: boolean) => void;
}

/**
 * What placing the order after an approval came to:
 * - `completed`: the order is placed
 * - `restart`: the payment was declined and its session is still open, so the
 *   shopper can choose another way to pay in the same SDK window
 * - `failed`: this approval cannot be used
 */
export type ApprovalOutcome = "completed" | "restart" | "failed";

export interface GatewayFormHandle {
  /**
   * Pays with what the shopper entered. An error means nothing was paid.
   *
   * @param billing for an SDK whose own billing fields the form hides
   */
  confirmPayment: (
    returnUrl: string,
    billing: BillingDetails,
  ) => Promise<PaymentResult>;
}

/** Who pays, as saved on the cart, so a form need not ask for it again. */
export interface BillingDetails {
  address: Address | null;
  email: string | null;
}

export interface SavedCardPayment {
  method: PaymentMethod;
  sessionData: Record<string, unknown>;
  /** The card's `gateway_payment_profile_id`. */
  cardId: string;
  returnUrl: string;
}

export interface PaymentResult {
  error?: string;
}

export interface ExpressCheckoutButtonProps {
  cart: Cart;
  basePath: string;
  onComplete: () => void | Promise<void>;
  onProcessingChange?: (processing: boolean) => void;
  onAvailabilityChange?: (available: boolean) => void;
  /**
   * Called before a wallet writes an address to the cart, which keeps it when
   * the shopper then closes the wallet without paying.
   */
  onAddressWrite?: () => void;
  /** Called with the cart to show when its total changed as payment started. */
  onCartChange?: (cart: Cart) => void;
  maxColumns?: number;
  showDivider?: boolean;
}
