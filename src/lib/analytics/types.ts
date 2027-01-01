import type { Consent, ConsentCategory } from "./consent";
import type { CommerceEvent, CommerceEventType } from "./events";

export interface AnalyticsProvider {
  id: string;
  /**
   * What the shopper must allow first. Until then the provider's script does
   * not load and it receives no event.
   */
  consent: ConsentCategory;
  /**
   * Other categories the vendor takes the shopper's choice for, through
   * `applyConsent`. The banner asks about them too; they don't hold back the
   * provider's script or events.
   */
  alsoAsks?: readonly ConsentCategory[];
  /**
   * One handler per event the vendor wants; the others are left out. Handlers
   * run synchronously, because the page may navigate right after the event.
   */
  handlers: {
    [Type in CommerceEventType]?: (event: CommerceEvent<Type>) => void;
  };
  /**
   * Hears the choice before the provider's script and first event, and again
   * at every change once it has loaded. For getting ready to take events, and
   * for a vendor with consent settings of its own. Synchronous, because an
   * event may follow at once.
   */
  applyConsent?: (consent: Consent) => void;
  /**
   * Removes what the vendor keeps in this browser that the choice no longer
   * covers, such as its cookies. Runs on every page load too, so it must do
   * nothing when nothing is left. The page reloads afterwards if the provider
   * lost its own consent after its script had loaded.
   */
  forgetRefused?: (consent: Consent) => Promise<void>;
  /**
   * Drops the shopper the vendor remembers after they sign out here. Signing
   * out does not change their consent. Resolves
   * to whether the page must reload to finish.
   */
  forgetCustomer?: () => Promise<boolean>;
  /**
   * Starts reloading this tab when the shopper signs out in another one.
   * Returns a function that stops it.
   */
  reloadOnSignOutElsewhere?: () => () => void;
}

export interface ProviderScriptProps {
  /** The store's account id with the vendor, from a server-side variable. */
  accountId: string;
}
