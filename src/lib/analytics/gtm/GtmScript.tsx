import { GoogleTagManager } from "@next/third-parties/google";

/** Google Tag Manager's container, when GTM_ID is set. */
export function GtmScript() {
  const gtmId = process.env.GTM_ID;
  return gtmId ? <GoogleTagManager gtmId={gtmId} /> : null;
}
