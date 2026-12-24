"use client";

import type { LocaleCode } from "@spree/sdk";
import { useTranslations } from "next-intl";
import {
  type ComponentProps,
  type FormEvent,
  useId,
  useMemo,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { CountrySelect } from "@/components/ui/country-select";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
} from "@/components/ui/popover";
import { type CountryWithMarket, useStore } from "@/contexts/StoreContext";
import { useCountrySwitch } from "@/hooks/useCountrySwitch";
import { useOpenOnceMounted } from "@/hooks/useLazyOverlay";
import { routeCountryOf } from "@/lib/codes";
import { countryName } from "@/lib/utils/format";

interface RegionPreferencesPopoverProps {
  variant: "menu" | "footer" | "header";
  /** The button that opens the popover, which also places it. */
  trigger: HTMLElement | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type PopoverChangeDetails = Parameters<
  NonNullable<ComponentProps<typeof Popover>["onOpenChange"]>
>[1];

function getCountry(
  countries: CountryWithMarket[],
  countryIso: string,
): CountryWithMarket | undefined {
  return countries.find(
    (entry) => entry.iso.toLowerCase() === countryIso.toLowerCase(),
  );
}

function getSupportedLocales(entry: CountryWithMarket): LocaleCode[] {
  return entry.supported_locales.length > 0
    ? entry.supported_locales
    : [entry.default_locale];
}

/** The form `RegionPreferences` opens, in a popover beside its trigger. */
export function RegionPreferencesPopover({
  variant,
  trigger,
  open,
  onOpenChange,
}: RegionPreferencesPopoverProps) {
  const t = useTranslations("regionPreferences");
  const { countries, country, locale } = useStore();
  const popoverOpen = useOpenOnceMounted(open);
  const [wasOpen, setWasOpen] = useState(open);
  const [draftCountry, setDraftCountry] = useState(country);
  const [draftLocale, setDraftLocale] = useState(locale);
  const [switchError, setSwitchError] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const { isCartLoading, isCountryNavigating, handleCountrySelect } =
    useCountrySwitch({
      currentCountry: country,
      currentLocale: locale,
      onBeforeNavigate: () => onOpenChange(false),
    });

  const selectedCountry =
    getCountry(countries, draftCountry) ?? getCountry(countries, country);
  const localeOptions = selectedCountry
    ? getSupportedLocales(selectedCountry)
    : [locale];
  const languageDisplayNames = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale], { type: "language" });
    } catch {
      return null;
    }
  }, [locale]);

  // Every session starts from the current region.
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setDraftCountry(country);
      setDraftLocale(locale);
      setSwitchError(false);
    }
  }

  // Pressing the trigger closes the popover through its own click. Closing it
  // on the press as well would let that click open it again. Escape still
  // closes it while the trigger has focus.
  function handleOpenChange(
    nextOpen: boolean,
    details: PopoverChangeDetails,
  ): void {
    const { event } = details;
    // Where the press or the focus went: `focusout` names it as related.
    const target =
      event instanceof FocusEvent && event.type === "focusout"
        ? event.relatedTarget
        : event?.target;
    if (
      !nextOpen &&
      details.reason !== "escape-key" &&
      target instanceof Node &&
      trigger?.contains(target)
    ) {
      details.cancel();
      return;
    }
    onOpenChange(nextOpen);
  }

  function handleCountryChange(nextCountry: string): void {
    const entry = getCountry(countries, nextCountry);
    if (!entry) return;

    const supportedLocales = getSupportedLocales(entry);
    setDraftCountry(routeCountryOf(entry.iso));
    // A new country starts in its market's own language; the shopper can
    // still pick another the market supports.
    setDraftLocale(
      supportedLocales.includes(entry.default_locale)
        ? entry.default_locale
        : supportedLocales[0],
    );
    setSwitchError(false);
  }

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ): Promise<void> {
    event.preventDefault();
    if (!selectedCountry) return;

    setSwitchError(false);
    const switched = await handleCountrySelect(selectedCountry, draftLocale);
    if (!switched) {
      setSwitchError(true);
    } else if (
      selectedCountry.iso.toLowerCase() === country.toLowerCase() &&
      draftLocale === locale
    ) {
      onOpenChange(false);
    }
  }

  return (
    <Popover open={popoverOpen} onOpenChange={handleOpenChange}>
      {/* A dropdown under its trigger: the header's sits below it, aligned
          right; the footer's and the mobile menu's open upwards. The popover has
          role="dialog", named by its title. */}
      <PopoverContent
        anchor={trigger}
        finalFocus={trigger ?? undefined}
        align={
          variant === "header" ? "end" : variant === "menu" ? "center" : "start"
        }
        side={variant === "header" ? "bottom" : "top"}
        sideOffset={8}
        collisionPadding={16}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="w-[22rem] max-w-[calc(100vw-2rem)] gap-0 rounded-md p-6 shadow-lg"
      >
        <form onSubmit={handleSubmit}>
          <div className="flex flex-col gap-1">
            <PopoverTitle id={titleId} className="text-base">
              {t("title")}
            </PopoverTitle>
            <PopoverDescription id={descriptionId}>
              {t("description")}
            </PopoverDescription>
          </div>

          <FieldGroup className="mt-6 gap-5">
            <Field>
              <FieldLabel htmlFor="region-preferences-country">
                {t("region")}
              </FieldLabel>
              <CountrySelect
                id="region-preferences-country"
                value={draftCountry}
                onValueChange={handleCountryChange}
                options={countries.map((entry) => ({
                  code: entry.iso,
                  label: `${countryName(entry.iso, locale)} (${entry.currency})`,
                }))}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="region-preferences-language">
                {t("language")}
              </FieldLabel>
              <NativeSelect
                id="region-preferences-language"
                className="w-full"
                value={draftLocale}
                onChange={(event) => {
                  const next = localeOptions.find(
                    (code) => code === event.target.value,
                  );
                  if (!next) return;
                  setDraftLocale(next);
                  setSwitchError(false);
                }}
              >
                {localeOptions.map((localeCode) => (
                  <NativeSelectOption key={localeCode} value={localeCode}>
                    {languageDisplayNames?.of(localeCode) ?? localeCode} (
                    {localeCode.toUpperCase()})
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>

            {switchError ? (
              <FieldError>{t("updatePreferencesFailed")}</FieldError>
            ) : null}
          </FieldGroup>

          <div className="mt-6">
            <Button
              type="submit"
              className="w-full"
              disabled={
                !selectedCountry || isCartLoading || isCountryNavigating
              }
            >
              {isCountryNavigating
                ? t("updatingPreferences")
                : t("updatePreferences")}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
