"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { closeCookieSettings } from "@/components/consent/settings";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CloseIcon } from "@/components/ui/close-icon";
import {
  type Consent,
  type ConsentCategory,
  saveConsent,
} from "@/lib/analytics";

interface ConsentBannerProps {
  /** What to ask about: the categories the store has a provider for. */
  categories: ConsentCategory[];
  /** The shopper's answers so far. */
  consent: Consent;
  /** Some category still has no answer, so the banner can't just be closed. */
  unanswered: boolean;
  /** Rises when the shopper opens it from a footer, so it takes focus. */
  settingsRequests: number;
  privacyLink: ReactNode;
}

/**
 * Asks which optional cookies the store may use. It sits over the bottom of
 * the page without blocking it, and first in the document, so a keyboard or a
 * screen reader reaches it before the page. Every choice looks the same.
 */
export function ConsentBanner({
  categories,
  consent,
  unanswered,
  settingsRequests,
  privacyLink,
}: ConsentBannerProps) {
  const t = useTranslations("consent");
  const id = useId();
  const ref = useRef<HTMLElement>(null);
  const [allowed, setAllowed] = useState<Consent>(consent);

  useEffect(() => {
    if (settingsRequests > 0) ref.current?.focus({ preventScroll: true });
  }, [settingsRequests]);

  // globals.css adds this height below the page, so whatever the banner covers
  // can be scrolled clear of it.
  useEffect(() => {
    const banner = ref.current;
    if (!banner) return;
    const page = document.documentElement;
    const observer = new ResizeObserver(() => {
      const gap = parseFloat(getComputedStyle(banner).bottom) || 0;
      page.style.setProperty(
        "--consent-banner-height",
        `${banner.offsetHeight + gap}px`,
      );
    });
    observer.observe(banner);
    return () => {
      observer.disconnect();
      page.style.removeProperty("--consent-banner-height");
    };
  }, []);

  const choose = (isAllowed: (category: ConsentCategory) => boolean): void => {
    // The pressed button is about to go, and focus with it.
    if (
      settingsRequests === 0 &&
      ref.current?.contains(document.activeElement)
    ) {
      document.getElementById("main-content")?.focus({ preventScroll: true });
    }
    saveConsent(
      Object.fromEntries(
        categories.map((category) => [category, isAllowed(category)]),
      ),
    );
    closeCookieSettings();
  };

  const choices = [
    { label: t("rejectAll"), isAllowed: () => false },
    {
      label: t("save"),
      isAllowed: (category: ConsentCategory) => allowed[category] === true,
    },
    { label: t("acceptAll"), isAllowed: () => true },
  ];

  return (
    <section
      ref={ref}
      aria-labelledby={`${id}-title`}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !unanswered) closeCookieSettings();
      }}
      className="fixed inset-x-0 bottom-0 z-40 flex max-h-[60dvh] flex-col gap-4 border-t border-border bg-background px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-foreground shadow-lg outline-none duration-300 animate-in fade-in-0 slide-in-from-bottom-4 motion-reduce:animate-none focus-visible:ring-2 focus-visible:ring-ring/50 lg:start-6 lg:end-auto lg:bottom-6 lg:max-h-[80dvh] lg:w-md lg:border lg:pb-5 print:hidden"
    >
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        <div className="flex items-start justify-between gap-4">
          <h2 id={`${id}-title`} className="text-lg leading-6 font-light">
            {t("title")}
          </h2>
          {!unanswered && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("close")}
              onClick={closeCookieSettings}
            >
              <CloseIcon />
            </Button>
          )}
        </div>
        <p className="mt-1 text-sm leading-5 font-light text-muted-foreground">
          {t("description")} {privacyLink}
        </p>

        <ul className="mt-4 grid gap-3 sm:max-lg:grid-cols-3 sm:max-lg:gap-6">
          <li className="text-sm leading-5">
            <span className="flex items-center justify-between gap-3">
              {t("necessary")}
              <span className="font-light text-muted-foreground">
                {t("alwaysOn")}
              </span>
            </span>
            <span className="block font-light text-muted-foreground">
              {t("necessaryDescription")}
            </span>
          </li>
          {categories.map((category) => (
            <li key={category} className="text-sm leading-5">
              <label
                htmlFor={`${id}-${category}`}
                className="flex cursor-pointer items-center justify-between gap-3"
              >
                {t(category)}
                <Checkbox
                  id={`${id}-${category}`}
                  aria-describedby={`${id}-${category}-description`}
                  // Consent is the shopper's: a browser agent may not give it.
                  data-agent-confirm={t(category)}
                  checked={allowed[category] === true}
                  onCheckedChange={(checked) =>
                    setAllowed({ ...allowed, [category]: checked === true })
                  }
                />
              </label>
              <span
                id={`${id}-${category}-description`}
                className="block font-light text-muted-foreground"
              >
                {t(`${category}Description`)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="grid shrink-0 grid-cols-3 gap-2">
        {choices.map(({ label, isAllowed }) => (
          <Button
            key={label}
            type="button"
            variant="outline"
            size="sm"
            // One size for all three: the longest label sets the height.
            className="h-auto min-h-11 w-full px-1 py-1.5 text-xs whitespace-normal"
            data-agent-confirm={label}
            onClick={() => choose(isAllowed)}
          >
            {label}
          </Button>
        ))}
      </div>
    </section>
  );
}
