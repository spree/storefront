"use client";

import type { LocaleCode } from "@spree/sdk";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/contexts/CartContext";
import type { CountryWithMarket } from "@/contexts/StoreContext";
import { matchLocale } from "@/i18n/normalize";
import { type RouteCountry, routeCountryOf } from "@/lib/codes";
import { updateCartMarket, updateOtherCartsMarket } from "@/lib/data/checkout";
import { rebaseAccountRedirectSearch } from "@/lib/utils/account-redirect";
import { whileSwitchingRegion, whileUsingCart } from "@/lib/utils/cart-lock";
import { setStoreCookies } from "@/lib/utils/cookies";
import {
  readLocaleAlternates,
  resolveLocaleSwitchPath,
} from "@/lib/utils/locale-switch";

interface UseCountrySwitchOptions {
  currentCountry: RouteCountry;
  currentLocale: LocaleCode;
  onBeforeNavigate?: () => void;
}

interface UseCountrySwitchResult {
  isCartLoading: boolean;
  isCountryNavigating: boolean;
  handleCountrySelect: (
    entry: CountryWithMarket,
    locale?: LocaleCode,
  ) => Promise<boolean>;
}

export function useCountrySwitch({
  currentCountry,
  currentLocale,
  onBeforeNavigate,
}: UseCountrySwitchOptions): UseCountrySwitchResult {
  const { loading: isCartLoading, refreshCart } = useCart();
  const pathname = usePathname();
  const [isCountryNavigating, setIsCountryNavigating] = useState(false);

  const handleCountrySelect = async (
    entry: CountryWithMarket,
    locale?: LocaleCode,
  ): Promise<boolean> => {
    const nextCountry = routeCountryOf(entry.iso);
    const activeCountry = currentCountry.toLowerCase();
    const matchedLocale = matchLocale(locale, entry.supported_locales);
    const newLocale =
      entry.supported_locales.find((code) => code === matchedLocale) ??
      entry.default_locale;

    if (isCountryNavigating) {
      return false;
    }

    if (nextCountry === activeCountry && newLocale === currentLocale) {
      return true;
    }

    if (isCartLoading) {
      return false;
    }

    setIsCountryNavigating(true);

    const newCurrency = entry.currency;
    const currentBasePath = `/${activeCountry}/${currentLocale}`;
    const nextBasePath = `/${nextCountry}/${newLocale}`;
    // Translated slugs differ per locale: land on the page's alternate for
    // the target locale instead of reusing the current slug (which 404s).
    const newPath = resolveLocaleSwitchPath(
      pathname,
      nextBasePath,
      readLocaleAlternates(document),
    );

    try {
      return await whileSwitchingRegion(async () => {
        // Not the cart this tab last read: another tab may have replaced it.
        const lookup = await refreshCart();
        if (!lookup.success) return false;

        const { cart } = lookup;
        if (
          cart &&
          (cart.currency !== newCurrency || cart.locale !== newLocale)
        ) {
          const result = await updateCartMarket(cart.id, {
            currency: newCurrency,
            locale: newLocale,
          });

          if (!result.success) {
            return false;
          }
        }

        // The region is the whole browser's, so its other cart follows. A
        // failure there must not keep the shopper in the old region.
        await whileUsingCart(() =>
          updateOtherCartsMarket(cart?.id, {
            currency: newCurrency,
            locale: newLocale,
          }),
        ).catch(() => {});

        setStoreCookies(nextCountry, newLocale);
        onBeforeNavigate?.();
        const nextSearch = rebaseAccountRedirectSearch(
          window.location.search,
          currentBasePath,
          nextBasePath,
        );
        window.location.assign(
          `${newPath}${nextSearch}${window.location.hash}`,
        );
        return true;
      });
    } catch {
      return false;
    } finally {
      setIsCountryNavigating(false);
    }
  };

  return {
    isCartLoading,
    isCountryNavigating,
    handleCountrySelect,
  };
}
