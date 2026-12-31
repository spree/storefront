import type { LocaleCode } from "@spree/sdk";
import { type Client, createClient, type Store } from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { DEFAULT_LOCALE, resolveSupportedLocale } from "@/i18n/locales";
import { getConfig } from "@/lib/spree";
import { FALLBACK_STORE_NAME, getDefaultLocale } from "@/lib/store";

/**
 * Upper bound on the store lookup. Every page's chrome and metadata and every
 * transactional email wait on it, so a stalled Store API is cut off here and
 * `getStore` falls back instead of hanging until the runtime gives up.
 */
const STORE_TIMEOUT_MS = 3000;

let storeClient: Client | null = null;

/**
 * A client of its own so the lookup is a single request cancelled at the
 * timeout, rather than one left running (and retried) against a Store API
 * that is already slow.
 */
function getStoreClient(): Client {
  if (!storeClient) {
    const { baseUrl, publishableKey } = getConfig();
    storeClient = createClient({
      baseUrl,
      publishableKey,
      retry: false,
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: AbortSignal.timeout(STORE_TIMEOUT_MS),
        }),
    });
  }
  return storeClient;
}

async function cachedGetStore(locale: LocaleCode): Promise<Store> {
  "use cache: remote";
  cacheLife("hours");
  cacheTag("store");
  return getStoreClient().store.get({ locale });
}

/**
 * The current store's name and default SEO metadata, translated into
 * `locale` (the Store API falls back to the store's default locale for
 * missing translations). Never throws: an API outage degrades to the
 * fallback name rather than taking down every page's chrome and metadata.
 */
export const getStore = cache(async (locale?: LocaleCode): Promise<Store> => {
  const resolvedLocale =
    resolveSupportedLocale(locale ?? getDefaultLocale()) ?? DEFAULT_LOCALE;
  try {
    return await cachedGetStore(resolvedLocale);
  } catch (error) {
    unstable_rethrow(error);
    console.error("getStore: failed to load the current store", error);
    return {
      id: "",
      name: FALLBACK_STORE_NAME,
      seo_title: null,
      meta_description: null,
      meta_keywords: null,
      facebook: null,
      twitter: null,
      instagram: null,
      customer_support_email: null,
      logo_url: null,
      storefront_url: null,
      company_registration: false,
      seller_pages: false,
    };
  }
});

/**
 * Whether customers can register a company right now, read past the cache
 * `getStore` keeps for up to an hour. Throws when the store can't be asked,
 * which is no answer. Offers on other pages read `company_registration` from
 * `getStore`.
 */
export async function isCompanyRegistrationOpen(): Promise<boolean> {
  const { company_registration } = await getStoreClient().store.get();
  return company_registration;
}

/** The `<title>` for the store: its SEO title, else its name. */
export function storeSeoTitle(store: Store): string {
  return store.seo_title || store.name;
}
