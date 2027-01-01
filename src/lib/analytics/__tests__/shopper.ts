import { CONSENT_COOKIE, type Consent, serializeConsent } from "../consent";

/** Puts the store's providers and the shopper's stored choice in the page. */
export function setUpConsent(providerIds: string, consent: Consent): void {
  document.documentElement.dataset.analytics = providerIds;
  storeConsent(serializeConsent(consent));
}

/** Stores a choice as another tab would: this one is not told. */
export function storeConsent(value: string): void {
  // biome-ignore lint/suspicious/noDocumentCookie: jsdom has no Cookie Store API
  document.cookie = `${CONSENT_COOKIE}=${value}; path=/`;
}

export function clearConsent(): void {
  delete document.documentElement.dataset.analytics;
  // biome-ignore lint/suspicious/noDocumentCookie: jsdom has no Cookie Store API
  document.cookie = `${CONSENT_COOKIE}=; Max-Age=0; path=/`;
}
