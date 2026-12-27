import type { CurrencyCode } from "@spree/sdk";
import { sessionString } from "../session-string";

/** What Adyen Drop-in loads with, from an Adyen payment session. */
export interface AdyenSessionOptions {
  sessionId: string;
  sessionData: string;
  /** The client key of the credential that created the session. */
  clientKey: string;
  environment: "test" | "live";
}

/**
 * An Adyen session's Drop-in options. Spree writes the client key and
 * environment on every session, so one without them is a misconfigured
 * backend (a client key is blank until the gateway's setup has run): the
 * method shows as unavailable rather than loading Drop-in in a guessed
 * environment.
 *
 * @param data the session's external data, with `_external_id` added
 */
export function adyenSessionOptions(
  data: Record<string, unknown>,
): AdyenSessionOptions | undefined {
  const sessionId = sessionString(data, "_external_id");
  const sessionData = sessionString(data, "session_data");
  const clientKey = sessionString(data, "client_key");
  const environment = data.environment;
  if (!sessionId || !sessionData || !clientKey) return undefined;
  if (environment !== "test" && environment !== "live") return undefined;
  return { sessionId, sessionData, clientKey, environment };
}

// Adyen's currency table is leading over ISO 4217 for these
// (docs.adyen.com/development-resources/currency-codes).
const ADYEN_DECIMALS: Record<string, number> = {
  CLP: 2,
  ISK: 2,
  CVE: 0,
  IDR: 0,
};

/**
 * An amount in the minor units Adyen counts for the currency, for Drop-in's
 * displayed total.
 */
export function adyenMinorUnits(
  amount: string,
  currency: CurrencyCode,
): number {
  const code = currency.toUpperCase();
  const decimals =
    ADYEN_DECIMALS[code] ??
    new Intl.NumberFormat("en", {
      style: "currency",
      currency: code,
    }).resolvedOptions().maximumFractionDigits ??
    2;
  return Math.round(Number(amount) * 10 ** decimals);
}
