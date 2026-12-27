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

/**
 * The decimals Drop-in counts for each currency that does not have two, from
 * `currency-decimals.js` in its SDK. Adyen's table differs from ISO 4217 and
 * from `Intl`, which gives HUF and COP none, for example
 * (docs.adyen.com/development-resources/currency-codes).
 */
const ADYEN_DECIMALS: Record<string, number> = {
  ...decimals(
    0,
    "BYR CVE DJF GHC GNF IDR JPY KMF KRW PYG RWF UGX VND VUV XAF XOF XPF",
  ),
  ...decimals(1, "MRO"),
  ...decimals(3, "BHD IQD JOD KWD LYD OMR TND"),
};

function decimals(count: number, currencies: string): Record<string, number> {
  return Object.fromEntries(currencies.split(" ").map((code) => [code, count]));
}

/**
 * An amount in the minor units Adyen counts for the currency, for Drop-in's
 * displayed total.
 */
export function adyenMinorUnits(
  amount: string,
  currency: CurrencyCode,
): number {
  const count = ADYEN_DECIMALS[currency.toUpperCase()] ?? 2;
  return Math.round(Number(amount) * 10 ** count);
}
