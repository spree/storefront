"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { CountryFlag } from "@/components/ui/country-flag";
import { Globe } from "@/components/ui/icons";
import { useStore } from "@/contexts/StoreContext";
import { useOverlayMounted } from "@/hooks/useLazyOverlay";
import { countryCodeOf } from "@/lib/codes";
import { countryName } from "@/lib/utils/format";

const loadPopover = () =>
  import("@/components/layout/RegionPreferencesPopover");

/** Start downloading the popover on intent, so it opens at once. */
const preloadPopover = (): void => {
  void loadPopover();
};

const RegionPreferencesPopover = dynamic(
  () =>
    loadPopover().then((mod) => ({ default: mod.RegionPreferencesPopover })),
  { loading: () => null },
);

interface RegionPreferencesProps {
  /**
   * `menu`: a full-width row at the foot of the mobile menu. `footer`: an
   * underlined text control. `header`: the country name and a globe, for the
   * announcement bar.
   */
  variant: "menu" | "footer" | "header";
}

/** The current region, language and currency, and the form to change them. */
export function RegionPreferences({ variant }: RegionPreferencesProps) {
  const t = useTranslations("regionPreferences");
  const { country, currency, locale } = useStore();
  const [open, setOpen] = useState(false);
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const mounted = useOverlayMounted(open);

  const summary = (
    <span className="flex cursor-pointer items-center gap-2 text-sm leading-none font-light text-foreground">
      <CountryFlag country={country} />
      <span>{countryName(countryCodeOf(country), locale)}</span>
      <span aria-hidden="true" className="h-3 w-px bg-border" />
      <span>{locale.toUpperCase()}</span>
      <span aria-hidden="true" className="h-3 w-px bg-border" />
      <span>{currency}</span>
    </span>
  );

  return (
    <>
      {variant === "header" ? (
        <button
          ref={setTrigger}
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen(!open)}
          onPointerEnter={preloadPopover}
          onFocus={preloadPopover}
          aria-label={t("title")}
          className="relative inline-flex h-9 cursor-pointer items-center gap-2 text-sm font-light text-foreground transition-colors outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span>{countryName(countryCodeOf(country), locale)}</span>
          <Globe aria-hidden="true" className="size-5" />
        </button>
      ) : (
        <button
          ref={setTrigger}
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen(!open)}
          onPointerEnter={preloadPopover}
          onFocus={preloadPopover}
          aria-label={t("title")}
          className={
            variant === "menu"
              ? "flex w-full items-center justify-center border-t border-border px-6 py-5 text-center transition-opacity outline-none hover:opacity-70 focus-visible:ring-2 focus-visible:ring-ring/50"
              : "relative inline-flex items-center pb-0.5 text-left outline-none after:absolute after:bottom-0 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-current after:content-[''] after:transition-transform after:duration-500 after:ease-in-out hover:after:origin-left hover:after:scale-x-100 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:after:origin-left focus-visible:after:scale-x-100 motion-reduce:after:transition-none"
          }
        >
          {summary}
        </button>
      )}
      {mounted && (
        <RegionPreferencesPopover
          variant={variant}
          trigger={trigger}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
