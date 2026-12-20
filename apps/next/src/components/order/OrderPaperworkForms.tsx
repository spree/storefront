"use client";

import type { Address, Country, CountryCode } from "@spree/sdk";
import {
  type AddressFormData,
  addressToFormData,
  formDataToAddress,
  updateAddressField,
} from "@spree/storefront/addresses";
import { useTranslations } from "next-intl";
import { type ReactNode, useId, useRef, useState, useTransition } from "react";
import { AddressFormFields } from "@/components/checkout/AddressFormFields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { FilePlus, Loader2, ReceiptText } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { useCountryStates } from "@/hooks/useCountryStates";
import { MAX_ORDER_DOCUMENT_BYTES } from "@/lib/constants/order-documents";
import { getCountry } from "@/lib/data/countries";
import { requestInvoice, uploadOrderDocument } from "@/lib/data/invoices";
import { isPlausibleTaxId } from "@/lib/utils/vat";

/**
 * A secondary action that stays a single button until the customer needs it,
 * then opens its form in a panel below. Closing it unmounts the form, which
 * drops what was typed and any error it showed.
 */
function Disclosure({
  trigger,
  icon,
  children,
}: {
  trigger: string;
  icon: ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  // Set on close, so the trigger takes focus back when it remounts and a
  // keyboard user is not dropped to the top of the page.
  const returnFocus = useRef(false);

  if (!open) {
    return (
      <Button
        ref={(button) => {
          if (button && returnFocus.current) {
            returnFocus.current = false;
            button.focus();
          }
        }}
        variant="secondary"
        size="sm"
        aria-expanded={false}
        aria-controls={panelId}
        onClick={() => setOpen(true)}
      >
        {icon}
        {trigger}
      </Button>
    );
  }

  return (
    // basis-full: an open panel takes its own row among the triggers.
    <div
      id={panelId}
      className="basis-full border border-border bg-muted p-4 sm:p-5"
    >
      {children(() => {
        returnFocus.current = true;
        setOpen(false);
      })}
    </div>
  );
}

function SubmitButton({
  pending,
  children,
}: {
  pending: boolean;
  children: ReactNode;
}) {
  return (
    <Button type="submit" size="sm" disabled={pending} aria-busy={pending}>
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

async function fetchStates(countryIso: CountryCode) {
  try {
    const country = await getCountry(countryIso);
    return country?.states ?? [];
  } catch {
    return [];
  }
}

/** Asks the seller for an invoice, with the company details to print on it. */
export function InvoiceRequestForm({
  orderId,
  companyName,
  billingAddress,
  countries,
}: {
  orderId: string;
  /** The order's company, offered as the name to invoice. */
  companyName: string | null;
  /** The order's billing address, the starting point for another one. */
  billingAddress: Address | null;
  /** Where an invoice can be addressed. Empty hides that option. */
  countries: Country[];
}) {
  const t = useTranslations("orders");

  return (
    <Disclosure
      trigger={t("requestInvoice")}
      icon={<ReceiptText aria-hidden />}
    >
      {(close) => (
        <InvoiceRequestFields
          orderId={orderId}
          companyName={companyName}
          billingAddress={billingAddress}
          countries={countries}
          onClose={close}
        />
      )}
    </Disclosure>
  );
}

function InvoiceRequestFields({
  orderId,
  companyName,
  billingAddress,
  countries,
  onClose,
}: {
  orderId: string;
  companyName: string | null;
  billingAddress: Address | null;
  countries: Country[];
  onClose: () => void;
}) {
  const t = useTranslations("orders");
  const tCommon = useTranslations("common");
  const [error, setError] = useState<string | null>(null);
  const [taxIdError, setTaxIdError] = useState<string | null>(null);
  const [otherAddress, setOtherAddress] = useState(false);
  const [address, setAddress] = useState<AddressFormData>(() => ({
    ...addressToFormData(billingAddress),
    company: companyName ?? billingAddress?.company ?? "",
  }));
  const [states, loadingStates] = useCountryStates(
    address.country_code,
    fetchStates,
    otherAddress,
  );
  const [pending, startTransition] = useTransition();
  const id = useId();

  return (
    <form
      // onSubmit rather than action: React clears an action form, losing
      // the customer's input when the request fails.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const taxId = String(formData.get("tax_id") ?? "");
        if (!isPlausibleTaxId(taxId)) {
          setTaxIdError(t("invoiceTaxIdInvalid"));
          return;
        }
        setTaxIdError(null);
        startTransition(async () => {
          setError(null);
          try {
            const result = await requestInvoice(orderId, {
              company_name: String(formData.get("company_name") ?? ""),
              tax_id: taxId,
              billing_address: otherAddress
                ? formDataToAddress(address)
                : undefined,
            });
            if (!result.success) setError(result.error);
          } catch {
            setError(t("paperworkError"));
          }
        });
      }}
    >
      <FieldGroup className="gap-4">
        <FieldDescription>{t("invoiceRequestHint")}</FieldDescription>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={`${id}-company`}>
              {t("invoiceCompanyName")}
            </FieldLabel>
            <Input
              id={`${id}-company`}
              name="company_name"
              autoComplete="organization"
              defaultValue={companyName ?? ""}
              maxLength={255}
              autoFocus
            />
          </Field>
          <Field data-invalid={taxIdError ? true : undefined}>
            <FieldLabel htmlFor={`${id}-tax-id`}>
              {t("invoiceTaxId")}
            </FieldLabel>
            <Input
              id={`${id}-tax-id`}
              name="tax_id"
              maxLength={32}
              spellCheck={false}
              aria-describedby={`${id}-tax-id-hint`}
              aria-invalid={taxIdError ? true : undefined}
              onChange={() => setTaxIdError(null)}
            />
            <FieldDescription id={`${id}-tax-id-hint`}>
              {t("invoiceTaxIdHint")}
            </FieldDescription>
            <FieldError>{taxIdError}</FieldError>
          </Field>
        </div>
        {countries.length > 0 && (
          <Field orientation="horizontal">
            <Checkbox
              id={`${id}-other-address`}
              checked={otherAddress}
              onCheckedChange={(checked) => setOtherAddress(checked === true)}
            />
            <FieldLabel htmlFor={`${id}-other-address`} className="font-normal">
              {t("invoiceOtherAddress")}
            </FieldLabel>
          </Field>
        )}
        {otherAddress && (
          <fieldset className="flex flex-col gap-3">
            <legend className="sr-only">{t("invoiceAddress")}</legend>
            <AddressFormFields
              address={address}
              countries={countries}
              states={states}
              loadingStates={loadingStates}
              onChange={(field, value) =>
                setAddress((previous) =>
                  updateAddressField(previous, field, value),
                )
              }
              idPrefix={`${id}-address`}
              autoCompleteSection="billing"
            />
          </fieldset>
        )}
        <FieldError>{error}</FieldError>
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={pending}>
            {t("sendInvoiceRequest")}
          </SubmitButton>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={onClose}
          >
            {tCommon("cancel")}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

/** Adds the customer's own paperwork, such as their purchase order. */
export function DocumentUploadForm({ orderId }: { orderId: string }) {
  const t = useTranslations("orders");

  return (
    <Disclosure trigger={t("addADocument")} icon={<FilePlus aria-hidden />}>
      {(close) => <DocumentUploadFields orderId={orderId} onClose={close} />}
    </Disclosure>
  );
}

function DocumentUploadFields({
  orderId,
  onClose,
}: {
  orderId: string;
  onClose: () => void;
}) {
  const t = useTranslations("orders");
  const tCommon = useTranslations("common");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = useId();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const file = formData.get("file");
        // An empty file passes `required`.
        if (!(file instanceof File) || file.size === 0) {
          setError(t("documentEmpty"));
          return;
        }
        // Checked here because a larger file fails Next's body limit before the action runs.
        if (file.size > MAX_ORDER_DOCUMENT_BYTES) {
          setError(t("documentTooLarge"));
          return;
        }
        startTransition(async () => {
          setError(null);
          try {
            const result = await uploadOrderDocument(orderId, formData);
            if (result.success) onClose();
            else setError(result.error);
          } catch {
            setError(t("paperworkError"));
          }
        });
      }}
    >
      <FieldGroup className="gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={`${id}-label`}>{t("documentName")}</FieldLabel>
            <Input id={`${id}-label`} name="label" maxLength={255} autoFocus />
          </Field>
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor={`${id}-file`}>{t("documentFile")}</FieldLabel>
            <Input
              id={`${id}-file`}
              name="file"
              type="file"
              required
              accept=".pdf,.jpg,.jpeg,.png,.heic,.webp,.doc,.docx,.xls,.xlsx,.ods,.csv"
              aria-describedby={`${id}-file-hint`}
              aria-invalid={error ? true : undefined}
              className="cursor-pointer file:mr-3 file:cursor-pointer"
            />
            <FieldDescription id={`${id}-file-hint`}>
              {t("documentHint")}
            </FieldDescription>
          </Field>
        </div>
        <FieldError>{error}</FieldError>
        <div className="flex flex-wrap gap-2">
          <SubmitButton pending={pending}>{t("addDocument")}</SubmitButton>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={onClose}
          >
            {tCommon("cancel")}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
