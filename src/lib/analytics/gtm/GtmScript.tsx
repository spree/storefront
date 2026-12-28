import { GoogleTagManager } from "@next/third-parties/google";
import type { ProviderScriptProps } from "../types";

/** Google Tag Manager's container. `accountId` is GTM_ID. */
export function GtmScript({ accountId }: ProviderScriptProps) {
  return <GoogleTagManager gtmId={accountId} />;
}
