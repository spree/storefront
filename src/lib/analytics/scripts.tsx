import { GtmScript } from "./gtm/GtmScript";
import { KlaviyoScript } from "./klaviyo/KlaviyoScript";

/**
 * Every provider's script. Apart from `index.ts` because it renders on the
 * server, where the vendors' account ids are.
 */
export function AnalyticsScripts() {
  return (
    <>
      <GtmScript />
      <KlaviyoScript />
    </>
  );
}
