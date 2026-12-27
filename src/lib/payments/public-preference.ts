import type { GatewayMethod } from "./types";

/**
 * Text Spree publishes with a payment method for the storefront to load it
 * with, such as a publishable key. Undefined when missing, blank or not text.
 */
export function publicPreference(
  method: GatewayMethod | null | undefined,
  name: string,
): string | undefined {
  const value = method?.public_preferences?.[name];
  return typeof value === "string" && value !== "" ? value : undefined;
}
