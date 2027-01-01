import { ConsentGate } from "./ConsentGate";
import { CONSENT_CATEGORIES, type ConsentCategory } from "./consent";
import { providers } from "./providers";

/**
 * What the server knows about the providers: which ones the store has an
 * account with. Apart from `index.ts` because the account ids are server-side
 * variables. A provider without an id here is off.
 */
function accountIds(): Record<string, string> {
  const ids: Record<string, string | undefined> = {
    gtm: process.env.GTM_ID,
    klaviyo: process.env.KLAVIYO_COMPANY_ID,
  };
  return Object.fromEntries(
    Object.entries(ids).flatMap(([provider, id]) =>
      id?.trim() ? [[provider, id.trim()]] : [],
    ),
  );
}

/** The configured providers' ids, for `data-analytics` on the document. */
export function configuredProviders(): string | undefined {
  return Object.keys(accountIds()).join(" ") || undefined;
}

/**
 * The categories to ask the shopper about: those a configured provider needs
 * or passes on to its vendor.
 * Without any there is no banner and no way to its settings.
 */
export function consentCategories(): ConsentCategory[] {
  const accounts = accountIds();
  return CONSENT_CATEGORIES.filter((category) =>
    providers.some(
      ({ id, consent, alsoAsks }) =>
        accounts[id] && (consent === category || alsoAsks?.includes(category)),
    ),
  );
}

/** Every configured provider's script, held back until the shopper allows it. */
export function AnalyticsScripts() {
  const accounts = accountIds();
  if (Object.keys(accounts).length === 0) return null;
  return <ConsentGate accounts={accounts} />;
}
