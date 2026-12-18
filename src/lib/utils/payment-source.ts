import type { Payment, PaymentSource } from "@spree/sdk";

/**
 * Logos in public/payment-methods/, by the `type` the Store API gives a
 * payment source. Spree names a type after its source class, so the Stripe
 * and Adyen integrations name some methods differently (`sepa_debit` and
 * `sepa_direct_debit`, `przelewy24` and `online_banking_poland`).
 */
export const PAYMENT_SOURCE_LOGOS: Record<string, string> = {
  affirm: "affirm",
  after_pay: "afterpay",
  afterpay: "afterpay",
  afterpay_clearpay: "afterpay",
  cash_app_afterpay: "afterpay",
  alipay: "alipay",
  alipay_hk: "alipay",
  bancontact: "bancontact",
  bank_transfer: "bank-transfer",
  bizum: "bizum",
  blik: "blik",
  cashapp: "cash-app",
  clearpay: "clearpay",
  eps: "eps",
  giropay: "giropay",
  ideal: "ideal",
  klarna: "klarna",
  mb_way: "mb-way",
  mbway: "mb-way",
  online_banking_poland: "przelewy24",
  p24: "przelewy24",
  przelewy24: "przelewy24",
  paypal: "paypal",
  paypo: "paypo",
  paysafecard: "paysafecard",
  revolut_pay: "revolut-pay",
  riverty: "riverty",
  scalapay: "scalapay",
  sepa_debit: "sepa",
  sepa_direct_debit: "sepa",
  swish: "swish",
  trustly: "trustly",
  twint: "twint",
  wechat_pay: "wechat-pay",
};

/** The type the Store API gives a source that has no kind of its own. */
const UNTYPED_SOURCE = "payment_source";

/** The path of a payment method's logo, or null when there is none. */
export function paymentSourceLogo(type: string | null | undefined) {
  const logo = type ? PAYMENT_SOURCE_LOGOS[type] : undefined;
  return logo ? `/payment-methods/${logo}.svg` : null;
}

/**
 * What a payment that isn't a card or store credit was paid with: the
 * provider's own method (BLIK, Klarna, iDEAL) when Spree recorded one, and
 * otherwise the store's payment method, such as "Stripe".
 */
export function paymentSourceDetails(payment: Payment): {
  name: string;
  logo: string | null;
  /** Spree recorded what the buyer used, not only the gateway. */
  typed: boolean;
  /** An unsaved card the gateway took (Adyen's), which has no brand. */
  isCard: boolean;
} {
  const source =
    payment.source_type === "payment_source"
      ? (payment.source as PaymentSource | null)
      : null;
  const typed =
    !!source?.type && source.type !== UNTYPED_SOURCE && !!source.display_name;

  return {
    name:
      typed && source
        ? source.display_name
        : (payment.payment_method?.name ?? ""),
    logo: typed ? paymentSourceLogo(source?.type) : null,
    typed,
    isCard: typed && source?.type === "card",
  };
}
