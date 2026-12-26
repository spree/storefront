import type { CommerceEvent, CommerceEventType } from "./events";
import { providers } from "./providers";
import type { AnalyticsProvider } from "./types";

export type { CommerceEvent, CommerceEventType } from "./events";

function send<Type extends CommerceEventType>(
  provider: AnalyticsProvider,
  event: CommerceEvent<Type>,
): void {
  provider.handlers[event.type]?.(event);
}

/** Runs one provider's code, so that an error in it stays with it. */
function guard<Result>(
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

function reportFailure(provider: AnalyticsProvider, error: unknown): void {
  if (process.env.NODE_ENV === "development") {
    console.warn(`Analytics provider "${provider.id}" failed`, error);
  }
}

/**
 * Sends an event to every provider that handles it, before it returns. A
 * provider that throws never reaches the page or stops the others.
 */
export function track(event: CommerceEvent): void {
  for (const provider of providers) {
    guard(provider, () => send(provider, event));
  }
}

/**
 * Makes every provider drop the shopper who signed out.
 *
 * @returns whether the caller must reload the page to finish, because a
 * provider asked for it or failed and may still hold the shopper
 */
export async function forgetCustomer(): Promise<boolean> {
  const reloads = await Promise.all(
    providers.map(async (provider) => {
      try {
        return (await provider.forgetCustomer?.()) ?? false;
      } catch (error) {
        reportFailure(provider, error);
        return true;
      }
    }),
  );
  return reloads.includes(true);
}

/**
 * Reloads this tab when the shopper signs out in another one, for providers
 * that still hold them in this tab's memory.
 *
 * @returns a function that stops listening
 */
export function reloadOnSignOutElsewhere(): () => void {
  const stops = providers.map((provider) => ({
    provider,
    stop: guard(provider, () => provider.reloadOnSignOutElsewhere?.()),
  }));
  return () => {
    for (const { provider, stop } of stops) guard(provider, () => stop?.());
  };
}
