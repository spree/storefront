import { type Consent, serializeConsent } from "./consent";
import type { AnalyticsProvider } from "./types";

/** Runs one provider's code, so that an error in it stays with it. */
export function guard<Result>(
  provider: AnalyticsProvider,
  run: () => Result,
): Result | undefined {
  try {
    return run();
  } catch (error) {
    reportFailure(provider, error);
    return undefined;
  }
}

export function reportFailure(
  provider: AnalyticsProvider,
  error: unknown,
): void {
  if (process.env.NODE_ENV === "development") {
    console.warn(`Analytics provider "${provider.id}" failed`, error);
  }
}

/**
 * Whether the store has an account with the provider. DocumentShell lists them
 * on the document, so this is known before React has hydrated anything.
 */
export function isConfigured({ id }: AnalyticsProvider): boolean {
  const ids = document.documentElement.dataset.analytics;
  return ids?.split(" ").includes(id) ?? false;
}

/** The choice each provider last heard, on this page load. */
const told = new Map<string, string>();

/** Tells a provider the choice, unless it has heard this one already. */
export function tellConsent(
  provider: AnalyticsProvider,
  consent: Consent,
): void {
  const value = serializeConsent(consent);
  if (told.get(provider.id) === value) return;
  provider.applyConsent?.(consent);
  told.set(provider.id, value);
}
