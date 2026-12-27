import { gtm } from "./gtm/provider";
import { klaviyo } from "./klaviyo/provider";
import type { AnalyticsProvider } from "./types";

/** Every provider, in the order they receive an event. */
export const providers: AnalyticsProvider[] = [gtm, klaviyo];
