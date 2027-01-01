import { useSyncExternalStore } from "react";
import {
  type Consent,
  consentValue,
  parseConsent,
  subscribeToConsent,
} from "./consent";

const notKnownYet = () => undefined;

/**
 * The shopper's choice: null before they made one, and undefined on the server
 * and while hydrating, where it is not known yet.
 */
export function useConsent(): Consent | null | undefined {
  const value = useSyncExternalStore<string | undefined>(
    subscribeToConsent,
    consentValue,
    notKnownYet,
  );
  return value === undefined ? undefined : parseConsent(value);
}
