"use client";

import type { Company, TaxIdentifier, TaxIdentifierKind } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import {
  AccountField,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { Button } from "@/components/ui/button";
import {
  likelyTaxNumberKind,
  type TaxNumber,
  taxAccess,
  taxOwner,
} from "@/lib/companies";
import {
  removeCompanyTaxNumber,
  setCompanyTaxNumber,
} from "@/lib/data/companies";
import { ConfirmButton } from "./ConfirmButton";
import { TaxNumberFields } from "./TaxNumberFields";
import { useCompanyAction } from "./useCompanyAction";

interface TaxNumbersProps {
  company: Company;
  numbers: TaxIdentifier[];
  /** Every kind the store knows, with its name. */
  kinds: TaxIdentifierKind[];
  /** The country in the URL. */
  country: string;
}

/** A company's tax numbers, changed only where the customer's role allows. */
export function TaxNumbers({
  company,
  numbers,
  kinds,
  country,
}: TaxNumbersProps) {
  const t = useTranslations("company.tax");
  const access = taxAccess(company);
  const [changing, setChanging] = useState<string | null>(null);
  const { pending, run } = useCompanyAction();
  const kindName = (kind: string) =>
    kinds.find((known) => known.kind === kind)?.name ?? kind;
  // A company has one number of each kind.
  const free = kinds.filter(
    ({ kind }) => !numbers.some((number) => number.kind === kind),
  );

  return (
    <AccountSurface>
      <AccountSectionHeader
        title={t("numbers")}
        description={
          access === "edit"
            ? t("numbersDescription", { company: company.name })
            : t(`access.${access}`, {
                company: company.name,
                owner: taxOwner(company).name,
              })
        }
      />
      {numbers.length === 0 ? (
        <p className="mt-6 text-body font-light text-muted-foreground">
          {t("noNumbers")}
        </p>
      ) : (
        <ul className="mt-6">
          {numbers.map((number) => (
            <li
              key={number.id}
              className="border-b border-border py-5 first:pt-0 last:border-b-0 last:pb-0"
            >
              {access === "edit" && changing === number.kind ? (
                <ChangeNumber
                  companyId={company.id}
                  number={number}
                  kindName={kindName(number.kind)}
                  onClose={() => setChanging(null)}
                />
              ) : (
                <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-body font-light break-all text-foreground">
                      {number.value}
                    </p>
                    <p className="mt-1 text-body font-light text-muted-foreground">
                      {kindName(number.kind)}
                    </p>
                  </div>
                  {access === "edit" && (
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={pending}
                        aria-label={t("changeNumberNamed", {
                          number: number.value,
                        })}
                        onClick={() => setChanging(number.kind)}
                      >
                        {t("change")}
                      </Button>
                      <ConfirmButton
                        label={t("removeNumberNamed", { number: number.value })}
                        title={t("removeNumberTitle", { number: number.value })}
                        description={t("removeNumberDescription")}
                        confirmLabel={t("remove")}
                        disabled={pending}
                        onConfirm={() =>
                          run(
                            () =>
                              removeCompanyTaxNumber(company.id, number.kind),
                            {
                              onSuccess: () => {
                                toast.success(
                                  t("numberRemoved", { number: number.value }),
                                );
                              },
                            },
                          )
                        }
                      >
                        {t("remove")}
                      </ConfirmButton>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {access === "edit" && free.length > 0 && (
        <AddNumber
          // Starts over once its kind has a number.
          key={free.map(({ kind }) => kind).join()}
          companyId={company.id}
          kinds={free}
          country={country}
        />
      )}
    </AccountSurface>
  );
}

/** Saving a number, and what the store said against it. */
function useSaveNumber(companyId: string, onSaved?: () => void) {
  const t = useTranslations("company.tax");
  const [error, setError] = useState<string | null>(null);
  const { pending, run } = useCompanyAction();

  const save = (number: TaxNumber): void => {
    setError(null);
    run(() => setCompanyTaxNumber(companyId, number), {
      onSuccess: (saved) => {
        toast.success(t("numberSaved", { number: saved.value }));
        onSaved?.();
      },
      onRefused: setError,
    });
  };

  return { error, setError, pending, save };
}

function AddNumber({
  companyId,
  kinds,
  country,
}: {
  companyId: string;
  kinds: TaxIdentifierKind[];
  country: string;
}) {
  const t = useTranslations("company.tax");
  const [number, setNumber] = useState(() => ({
    kind: likelyTaxNumberKind(kinds, country),
    value: "",
  }));
  const { error, setError, pending, save } = useSaveNumber(companyId);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save({ kind: number.kind, value: number.value.trim() });
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={t("addNumber")}
      className="mt-6 space-y-5 border-t border-border pt-6"
    >
      <TaxNumberFields
        kinds={kinds}
        number={number}
        onChange={(next) => {
          setNumber(next);
          setError(null);
        }}
        error={error}
        disabled={pending}
      />
      <Button type="submit" disabled={pending}>
        {pending ? t("saving") : t("addNumber")}
      </Button>
    </form>
  );
}

function ChangeNumber({
  companyId,
  number,
  kindName,
  onClose,
}: {
  companyId: string;
  number: TaxIdentifier;
  kindName: string;
  onClose: () => void;
}) {
  const t = useTranslations("company.tax");
  const tc = useTranslations("common");
  const [value, setValue] = useState(number.value);
  const { error, setError, pending, save } = useSaveNumber(companyId, onClose);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save({ kind: number.kind, value: value.trim() });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <AccountField
        type="text"
        id={`tax-number-${number.id}`}
        autoComplete="off"
        spellCheck={false}
        maxLength={64}
        required
        pattern=".*\S.*"
        autoFocus
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        disabled={pending}
        label={kindName}
        error={error}
      />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t("saving") : t("save")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={pending}
          onClick={onClose}
        >
          {tc("cancel")}
        </Button>
      </div>
    </form>
  );
}
