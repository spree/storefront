import Script from "next/script";
import type { ProviderScriptProps } from "../types";

/** Klaviyo's onsite script. `accountId` is KLAVIYO_COMPANY_ID, a public key. */
export function KlaviyoScript({ accountId }: ProviderScriptProps) {
  const id = encodeURIComponent(accountId);

  return (
    <Script
      id="klaviyo-onsite"
      strategy="afterInteractive"
      src={`https://static.klaviyo.com/onsite/js/${id}/klaviyo.js?company_id=${id}`}
    />
  );
}
