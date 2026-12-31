"use client";

import type { Country, CountryCode, TaxExemptionReason } from "@spree/sdk";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useId, useState } from "react";
import { toast } from "sonner";
import { AccountField, AccountMessage } from "@/components/account/AccountUi";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { useCountryStates } from "@/hooks/useCountryStates";
import { CERTIFICATE_FILE_TYPES, MAX_CERTIFICATE_BYTES } from "@/lib/companies";
import { sendExemptionCertificate } from "@/lib/data/companies";
import { getCountry } from "@/lib/data/countries";
import { dateLocale } from "@/lib/utils/format";
import { useCompanyAction } from "./useCompanyAction";

const labelClassName = "mb-2 block text-sm font-normal text-foreground";

async function fetchStates(code: CountryCode) {
  return (await getCountry(code)).states ?? [];
}

/** Sends an exemption certificate for the store to review. */
export function SendCertificate({
  companyId,
  reasons,
  countries,
  country,
  onClose,
}: {
  companyId: string;
  reasons: TaxExemptionReason[];
  countries: Country[];
  /** The country in the URL. */
  country: string;
  onClose: () => void;
}) {
  const t = useTranslations("company.tax");
  const tc = useTranslations("common");
  const tf = useTranslations("customFields");
  const id = useId();
  const [countryCode, setCountryCode] = useState("");
  const [states, loadingStates] = useCountryStates(countryCode, fetchStates);
  const [issuedAt, setIssuedAt] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useCompanyAction();
  const locale = dateLocale(useLocale(), country);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    const form = new FormData(event.currentTarget);
    if (issuedAt) form.set("issued_at", issuedAt);
    if (expiresAt) form.set("expires_at", expiresAt);
    const file = form.get("file");
    // Checked here because a larger file fails Next's body limit before the
    // action runs.
    if (file instanceof File && file.size > MAX_CERTIFICATE_BYTES) {
      setError(t("documentTooLarge"));
      return;
    }
    run(() => sendExemptionCertificate(companyId, form), {
      onSuccess: () => {
        toast.success(t("certificateSent"));
        onClose();
      },
      onRefused: setError,
    });
  };

  const dateField = (
    name: string,
    label: string,
    value: string | null,
    onChange: (value: string | null) => void,
  ) => (
    <div>
      <label htmlFor={`${id}-${name}`} className={labelClassName}>
        {label}
      </label>
      <DatePicker
        id={`${id}-${name}`}
        value={value}
        onValueChange={onChange}
        locale={locale}
        disabled={pending}
        labels={{
          choose: tf("chooseDate", { label }),
          previousMonth: tf("previousMonth"),
          nextMonth: tf("nextMonth"),
        }}
      />
    </div>
  );

  return (
    <form
      onSubmit={handleSubmit}
      // The browser words an unusable date in English.
      onInvalidCapture={(event) => {
        const input = event.target;
        if (input instanceof HTMLInputElement && input.validity.customError) {
          event.preventDefault();
          setError(tf("invalidDate"));
        }
      }}
      aria-label={t("addCertificate")}
      className="mt-6 space-y-5 border-b border-border pb-6"
    >
      {error && (
        <AccountMessage role="alert" tone="error">
          {error}
        </AccountMessage>
      )}
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <AccountField
          type="text"
          id={`${id}-number`}
          name="certificate_number"
          autoComplete="off"
          spellCheck={false}
          maxLength={255}
          required
          pattern=".*\S.*"
          autoFocus
          disabled={pending}
          label={t("certificateNumber")}
        />
        <div>
          <label htmlFor={`${id}-reason`} className={labelClassName}>
            {t("reason")}
          </label>
          <NativeSelect
            id={`${id}-reason`}
            name="reason"
            className="w-full"
            defaultValue=""
            required
            disabled={pending}
          >
            <NativeSelectOption value="">
              {t("chooseReason")}
            </NativeSelectOption>
            {reasons.map((reason) => (
              <NativeSelectOption key={reason.id} value={reason.id}>
                {reason.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div>
          <label htmlFor={`${id}-country`} className={labelClassName}>
            {t("country")}
          </label>
          <NativeSelect
            id={`${id}-country`}
            name="country_code"
            className="w-full"
            value={countryCode}
            onChange={(event) => setCountryCode(event.target.value)}
            disabled={pending}
          >
            <NativeSelectOption value="">{t("everywhere")}</NativeSelectOption>
            {countries.map(({ iso, name }) => (
              <NativeSelectOption key={iso} value={iso}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        {states.length > 0 && (
          <div>
            <label htmlFor={`${id}-state`} className={labelClassName}>
              {t("state")}
            </label>
            <NativeSelect
              // Another country's state never carries over.
              key={countryCode}
              id={`${id}-state`}
              name="state_code"
              className="w-full"
              defaultValue=""
              disabled={pending || loadingStates}
            >
              <NativeSelectOption value="">
                {t("wholeCountry")}
              </NativeSelectOption>
              {states.map(({ abbr, name }) => (
                <NativeSelectOption key={abbr} value={abbr}>
                  {name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        )}
        <AccountField
          type="text"
          id={`${id}-authority`}
          name="issuing_authority"
          autoComplete="off"
          maxLength={255}
          disabled={pending}
          label={t("authority")}
        />
        {dateField("issued", t("issuedOn"), issuedAt, setIssuedAt)}
        {dateField("expires", t("validUntil"), expiresAt, setExpiresAt)}
        <AccountField
          type="file"
          id={`${id}-file`}
          name="file"
          accept={CERTIFICATE_FILE_TYPES}
          className="cursor-pointer py-2.5 file:mr-3 file:cursor-pointer"
          disabled={pending}
          label={t("document")}
          description={t("documentHint")}
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? t("sending") : t("sendCertificate")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={pending}
          onClick={onClose}
        >
          {tc("cancel")}
        </Button>
      </div>
    </form>
  );
}
