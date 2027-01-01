"use client";

import { useTranslations } from "next-intl";
import { loadConsentBanner } from "@/components/consent/load-banner";
import { openCookieSettings } from "@/components/consent/settings";
import { TriggerButton } from "@/components/ui/button";
import { preloadOverlay } from "@/components/ui/lazy-overlay";

const preloadBanner = (): void => preloadOverlay(loadConsentBanner);

export function CookieSettingsButton({ className }: { className?: string }) {
  const t = useTranslations("consent");

  return (
    <TriggerButton
      className={className}
      onClick={(event) => openCookieSettings(event.currentTarget)}
      onPointerEnter={preloadBanner}
      onFocus={preloadBanner}
    >
      {t("settings")}
    </TriggerButton>
  );
}
