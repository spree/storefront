"use client";

import { type ReactNode, useState } from "react";
import { loadConsentBanner } from "@/components/consent/load-banner";
import {
  closeCookieSettings,
  useCookieSettingsRequests,
} from "@/components/consent/settings";
import { LazyOverlay } from "@/components/ui/lazy-overlay";
import { type ConsentCategory, useConsent } from "@/lib/analytics";

interface ConsentPromptProps {
  categories: ConsentCategory[];
  privacyLink: ReactNode;
}

/**
 * Shows the banner until the shopper has answered for every category, and when
 * they reopen the cookie settings. A shopper who has chosen doesn't download it.
 */
export function ConsentPrompt({ categories, privacyLink }: ConsentPromptProps) {
  const consent = useConsent();
  const settingsRequests = useCookieSettingsRequests();
  // The banner's code didn't arrive. The footer's control then tries again.
  const [failed, setFailed] = useState(false);
  // Not known on the server, so the HTML never holds the banner.
  if (consent === undefined) return null;

  const unanswered = categories.some(
    (category) => consent?.[category] === undefined,
  );
  const open = (unanswered && !failed) || settingsRequests > 0;

  return (
    <LazyOverlay
      load={loadConsentBanner}
      open={open}
      onCancel={closeCookieSettings}
      onLoadError={() => setFailed(true)}
    >
      {(ConsentBanner) =>
        open ? (
          <ConsentBanner
            // Starts over with the choice another tab has just made.
            key={JSON.stringify(consent)}
            categories={categories}
            consent={consent ?? {}}
            unanswered={unanswered}
            settingsRequests={settingsRequests}
            privacyLink={privacyLink}
          />
        ) : null
      }
    </LazyOverlay>
  );
}
