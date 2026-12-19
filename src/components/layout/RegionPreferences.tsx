"use client";

import type { LocaleCode } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { type FormEvent, useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { CountryFlag } from "@/components/ui/country-flag";
import { CountrySelect } from "@/components/ui/country-select";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Globe } from "@/components/ui/icons";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { type CountryWithMarket, useStore } from "@/contexts/StoreContext";
import { useCountrySwitch } from "@/hooks/useCountrySwitch";
import { countryCodeOf, routeCountryOf } from "@/lib/codes";
import { countryName } from "@/lib/utils/format";

interface RegionPreferencesProps {
  /**
   * `menu`: a full-width row at the foot of the mobile menu. `footer`: an
   * underlined text control. `header`: the country name and a globe, for the
   * announcement bar.
   */
  variant: "menu" | "footer" | "header";
}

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

export function RegionPreferences({ variant }: RegionPreferencesProps) {
  const t = useTranslations("regionPreferences");
  const { countries, country, currency, locale } = useStore();
  const [open, setOpen] = useState(false);
  const [draftCountry, setDraftCountry] = useState(country);
  const [draftLocale, setDraftLocale] = useState(locale);
  const [switchError, setSwitchError] = useState(false);
  const titleId = useId();
  const descriptionId = useId();
  const { isCartLoading, isCountryNavigating, handleCountrySelect } =
    useCountrySwitch({
      currentCountry: country,
      currentLocale: locale,
      onBeforeNavigate: () => setOpen(false),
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

  function handleOpenChange(nextOpen: boolean): void {
    setOpen(nextOpen);
    if (nextOpen) {
      setDraftCountry(country);
      setDraftLocale(locale);
      setSwitchError(false);
    }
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
      setOpen(false);
    }
  }

  const trigger = (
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
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        {variant === "header" ? (
          <button
            type="button"
            aria-label={t("title")}
            className="relative inline-flex h-9 cursor-pointer items-center gap-2 text-sm font-light text-foreground transition-colors outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <span>{countryName(countryCodeOf(country), locale)}</span>
            <Globe aria-hidden="true" className="size-5" />
          </button>
        ) : (
          <button
            type="button"
            aria-label={t("title")}
            className={
              variant === "menu"
                ? "flex w-full items-center justify-center border-t border-border px-6 py-5 text-center transition-opacity outline-none hover:opacity-70 focus-visible:ring-2 focus-visible:ring-ring/50"
                : "relative inline-flex items-center pb-0.5 text-left outline-none after:absolute after:bottom-0 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-current after:content-[''] after:transition-transform after:duration-500 after:ease-in-out hover:after:origin-left hover:after:scale-x-100 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:after:origin-left focus-visible:after:scale-x-100 motion-reduce:after:transition-none"
            }
          >
            {trigger}
          </button>
        )}
      </PopoverTrigger>

      {/* A dropdown under its trigger: the header's sits below it, aligned
          right; the footer's and the mobile menu's open upwards. The popover has
          role="dialog", named by its title. */}
      <PopoverContent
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
