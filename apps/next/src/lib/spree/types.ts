import type { CountryCode, CurrencyCode, LocaleCode } from "@spree/sdk";
export interface SpreeNextConfig {
  /** Base URL of the Spree API (e.g., 'https://api.mystore.com') */
  baseUrl: string;
  /** Publishable API key for Store API access */
  publishableKey: string;
  /** Cookie name for the cart order token (default: '_spree_cart_token') */
  cartCookieName?: string;
  /** Cookie name for the JWT access token (default: '_spree_jwt') */
  accessTokenCookieName?: string;
  /** Cookie name for country (default: 'spree_country') */
  countryCookieName?: string;
  /** Cookie name for locale (default: 'spree_locale') */
  localeCookieName?: string;
  /** Default locale for API requests */
  defaultLocale?: LocaleCode;
  /** Default currency for API requests */
  defaultCurrency?: CurrencyCode;
  /** Default country ISO code for market resolution */
  defaultCountry?: CountryCode;
}

export interface SpreeNextOptions {
  /** Locale for translated content (e.g., 'en', 'fr') */
  locale?: LocaleCode;
  /** Currency for prices (e.g., 'USD', 'EUR') */
  currency?: CurrencyCode;
  /** Country ISO code for market resolution (e.g., 'US', 'DE') */
  country?: CountryCode;
}
