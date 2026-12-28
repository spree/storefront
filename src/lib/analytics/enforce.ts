import { readConsent, subscribeToConsent } from "./consent";
import { isConfigured, reportFailure, tellConsent } from "./delivery";
import { providers } from "./providers";

/** Providers whose script this page has started to load. */
const loaded = new Set<string>();
let watching = false;

/** Call right before a provider's script: it must know the choice first. */
export function beforeScript(id: string): void {
  const provider = providers.find((candidate) => candidate.id === id);
  const consent = readConsent();
  if (!provider || !consent) return;
  loaded.add(id);
  try {
    tellConsent(provider, consent);
  } catch (error) {
    reportFailure(provider, error);
  }
}

/**
 * Holds this page to the choice, now and at every change. It is never stopped:
 * a script runs until the page is left, wherever the shopper goes in the store.
 */
export function watchConsent(): void {
  if (watching) return;
  watching = true;
  subscribeToConsent(() => void enforceConsent());
  void enforceConsent();
}

/**
 * Makes every provider drop what the shopper no longer allows. A script can't
 * be unloaded, so the page reloads when a withdrawn one had loaded. The choice
 * is stored by then, so nothing loads again.
 */
export async function enforceConsent(): Promise<void> {
  const consent = readConsent();
  // Before a choice nothing has loaded, unless the cookie was deleted since.
  if (!consent && loaded.size === 0) return;
  const choice = consent ?? {};

  await Promise.all(
    providers.filter(isConfigured).map(async (provider) => {
      try {
        if (loaded.has(provider.id)) tellConsent(provider, choice);
        await provider.forgetRefused?.(choice);
      } catch (error) {
        reportFailure(provider, error);
      }
    }),
  );

  // Read again: the shopper may have allowed it back in the meantime.
  const current = readConsent() ?? {};
  const withdrawn = providers.some(
    (provider) => loaded.has(provider.id) && !current[provider.consent],
  );
  if (withdrawn) window.location.reload();
}
