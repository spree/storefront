import type { CommerceEvent, CommerceEventType } from "./events";

export interface AnalyticsProvider {
  id: string;
  /** What the shopper would consent to. Nothing reads it yet. */
  consent: "analytics" | "marketing";
  /**
   * One handler per event the vendor wants; the others are left out. Handlers
   * run synchronously, because the page may navigate right after the event.
   */
  handlers: {
    [Type in CommerceEventType]?: (event: CommerceEvent<Type>) => void;
  };
  /**
   * Drops the shopper the vendor remembers after they sign out here. Resolves
   * to whether the page must reload to finish.
   */
  forgetCustomer?: () => Promise<boolean>;
  /**
   * Starts reloading this tab when the shopper signs out in another one.
   * Returns a function that stops it.
   */
  reloadOnSignOutElsewhere?: () => () => void;
}
