/** Imports the banner, so the footer's control can start it on intent. */
export const loadConsentBanner = () =>
  import("@/components/consent/ConsentBanner").then((mod) => mod.ConsentBanner);
