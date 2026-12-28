import { sendGTMEvent } from "@next/third-parties/google";
import type { Consent } from "../consent";
import { expireCookies } from "../cookies";
import { PURCHASE_KEY_PREFIX } from "./storage";

/**
 * Google reads a consent command only from a function's `arguments` object: an
 * array or a plain object in the dataLayer is taken for something else.
 */
function gtag(..._command: unknown[]): void {
  // biome-ignore lint/complexity/noArguments: see above
  sendGTMEvent(arguments);
}

/** Google Consent Mode v2's settings for a choice. */
function consentSettings({ analytics, marketing }: Consent) {
  const analyticsSetting = analytics ? "granted" : "denied";
  const marketingSetting = marketing ? "granted" : "denied";
  return {
    analytics_storage: analyticsSetting,
    ad_storage: marketingSetting,
    ad_user_data: marketingSetting,
    ad_personalization: marketingSetting,
  };
}

let defaultSent = false;

/** Queues the denied default once, before anything else, then the choice. */
export function updateGoogleConsent(consent: Consent): void {
  if (!defaultSent) {
    gtag("consent", "default", consentSettings({}));
    defaultSent = true;
  }
  gtag("consent", "update", consentSettings(consent));
}

/** Google Analytics: `_ga`, `_ga_<stream>`, `_gid`, `_gat…`. */
const ANALYTICS_COOKIE = /^(_ga|_ga_.*|_gid|_gat.*)$/;
/** Google Ads clicks: `_gcl_au` and the like, and `_gac_<property>`. */
const MARKETING_COOKIE = /^(_gcl_|_gac_)/;

export async function forgetRefusedByGoogle({
  analytics,
  marketing,
}: Consent): Promise<void> {
  if (!analytics) forgetReportedOrders();
  await expireCookies(
    (name) =>
      (!analytics && ANALYTICS_COOKIE.test(name)) ||
      (!marketing && MARKETING_COOKIE.test(name)),
  );
}

function forgetReportedOrders(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PURCHASE_KEY_PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // Storage unavailable, so there is nothing in it either.
  }
}
