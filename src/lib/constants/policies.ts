/** The slug Spree gives the privacy policy it creates with a store. */
export const PRIVACY_POLICY_SLUG = "privacy-policy";

/** Policies shown in the consent checkbox (checkout + registration). */
export const CONSENT_POLICIES = [
  {
    name: "Privacy Policy",
    nameKey: "privacyPolicy",
    slug: PRIVACY_POLICY_SLUG,
  },
  {
    name: "Terms of Service",
    nameKey: "termsOfService",
    slug: "terms-of-service",
  },
];
