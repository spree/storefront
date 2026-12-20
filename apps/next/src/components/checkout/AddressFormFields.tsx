"use client";

import type { Country, State } from "@spree/sdk";
import type { AddressFormData } from "@spree/storefront/addresses";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { checkoutFieldClassName } from "@/components/checkout/CheckoutSection";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { cn } from "@/lib/utils";
import { countryName, sortByCountryName } from "@/lib/utils/format";

/** Address selects take the field height and the input's type size. */
const selectClassName = cn(
  "w-full",
  "[&_select]:h-12 [&_select]:px-4 [&_select]:pr-11 [&_select]:text-body [&_select]:font-light [&_select]:normal-case",
);

interface AddressFormFieldsProps {
  address: AddressFormData;
  countries: Country[];
  states: State[];
  loadingStates: boolean;
  onChange: (field: keyof AddressFormData, value: string) => void;
  idPrefix: string;
  /**
   * Autofill section for pages that show more than one address form, so the
   * browser fills shipping and billing from the right saved address.
   */
  autoCompleteSection?: "shipping" | "billing";
}

export function AddressFormFields({
  address,
  countries,
  states,
  loadingStates,
  onChange,
  idPrefix,
  autoCompleteSection,
}: AddressFormFieldsProps) {
  const autoComplete = (token: string): string =>
    autoCompleteSection ? `${autoCompleteSection} ${token}` : token;
  const t = useTranslations("address");
  const locale = useLocale();
  const sortedCountries = useMemo(
    () => sortByCountryName(countries, locale),
    [countries, locale],
  );
  const tc = useTranslations("common");
  const hasStates = states.length > 0;

  return (
    <div className="space-y-4">
      {/* Country — full width */}
      <div className="relative">
        <NativeSelect
          id={`${idPrefix}-country`}
          name="country"
          autoComplete={autoComplete("country")}
          aria-label={t("country")}
          className={selectClassName}
          value={address.country_code}
          onChange={(e) => onChange("country_code", e.target.value)}
          required
        >
          <NativeSelectOption value="" disabled>
            {t("selectCountry")}
          </NativeSelectOption>
          {sortedCountries.map((country) => (
            <NativeSelectOption key={country.iso} value={country.iso}>
              {countryName(country.iso, locale)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      {/* First name / Last name */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          className={checkoutFieldClassName}
          type="text"
          id={`${idPrefix}-first_name`}
          name="first_name"
          autoComplete={autoComplete("given-name")}
          aria-label={t("firstName")}
          value={address.first_name}
          onChange={(e) => onChange("first_name", e.target.value)}
          placeholder={t("firstName")}
        />
        <Input
          className={checkoutFieldClassName}
          type="text"
          id={`${idPrefix}-last_name`}
          name="last_name"
          autoComplete={autoComplete("family-name")}
          aria-label={t("lastName")}
          required
          value={address.last_name}
          onChange={(e) => onChange("last_name", e.target.value)}
          placeholder={t("lastName")}
        />
      </div>

      {/* Company */}
      <Input
        className={checkoutFieldClassName}
        type="text"
        id={`${idPrefix}-company`}
        name="company"
        autoComplete={autoComplete("organization")}
        aria-label={t("company")}
        value={address.company}
        onChange={(e) => onChange("company", e.target.value)}
        placeholder={t("company")}
      />

      {/* Address */}
      <Input
        className={checkoutFieldClassName}
        type="text"
        id={`${idPrefix}-address1`}
        name="address1"
        autoComplete={autoComplete("address-line1")}
        aria-label={t("address")}
        required
        value={address.address1}
        onChange={(e) => onChange("address1", e.target.value)}
        placeholder={t("address")}
      />

      {/* Apartment */}
      <Input
        className={checkoutFieldClassName}
        type="text"
        id={`${idPrefix}-address2`}
        name="address2"
        autoComplete={autoComplete("address-line2")}
        aria-label={t("apartment")}
        value={address.address2}
        onChange={(e) => onChange("address2", e.target.value)}
        placeholder={t("apartment")}
      />

      {/* City / State / ZIP — 3 columns from sm */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Input
          className={checkoutFieldClassName}
          type="text"
          id={`${idPrefix}-city`}
          name="city"
          autoComplete={autoComplete("address-level2")}
          aria-label={t("city")}
          required
          value={address.city}
          onChange={(e) => onChange("city", e.target.value)}
          placeholder={t("city")}
        />
        {loadingStates ? (
          <NativeSelect
            id={`${idPrefix}-state`}
            name="state"
            autoComplete={autoComplete("address-level1")}
            aria-label={t("stateProvince")}
            className={selectClassName}
            disabled
          >
            <NativeSelectOption value="">{tc("loading")}</NativeSelectOption>
          </NativeSelect>
        ) : hasStates ? (
          <NativeSelect
            id={`${idPrefix}-state`}
            name="state"
            autoComplete={autoComplete("address-level1")}
            aria-label={t("stateProvince")}
            className={selectClassName}
            value={address.state_code}
            onChange={(e) => onChange("state_code", e.target.value)}
            required
          >
            <NativeSelectOption value="" disabled>
              {t("selectState")}
            </NativeSelectOption>
            {states.map((state) => (
              <NativeSelectOption key={state.abbr} value={state.abbr}>
                {state.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          <Input
            className={checkoutFieldClassName}
            type="text"
            id={`${idPrefix}-state`}
            name="state"
            autoComplete={autoComplete("address-level1")}
            aria-label={t("stateProvince")}
            value={address.state_name}
            onChange={(e) => onChange("state_name", e.target.value)}
            placeholder={t("stateProvince")}
          />
        )}
        <Input
          className={checkoutFieldClassName}
          type="text"
          id={`${idPrefix}-postal_code`}
          name="postal_code"
          autoComplete={autoComplete("postal-code")}
          aria-label={t("zipCode")}
          required
          value={address.postal_code}
          onChange={(e) => onChange("postal_code", e.target.value)}
          placeholder={t("zipCode")}
        />
      </div>

      {/* Phone */}
      <Input
        className={checkoutFieldClassName}
        type="tel"
        id={`${idPrefix}-phone`}
        name="phone"
        autoComplete={autoComplete("tel")}
        aria-label={t("phone")}
        value={address.phone}
        onChange={(e) => onChange("phone", e.target.value)}
        placeholder={t("phone")}
      />
    </div>
  );
}
