"use client";

import type { CustomFieldDefinition } from "@spree/sdk";
import type {
  CustomFieldEntry,
  CustomFieldValue,
} from "@spree/storefront/checkout";
import {
  fromDateTimeLocal,
  isFilled,
  toApiValue,
  toDateTimeLocal,
  valueSignature,
} from "@spree/storefront/checkout";
import { useTranslations } from "next-intl";
import {
  type ReactNode,
  type Ref,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import {
  CheckoutSectionHeader,
  checkoutFieldClassName,
} from "@/components/checkout/CheckoutSection";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2 } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

// What a field's saved value reads as after a write whose outcome is unknown:
// it matches no value, so the next save sends that field again.
const UNKNOWN_SAVED = "\u0000unknown";

const subscribeNever = () => () => {};

export interface OrderFieldsSectionHandle {
  /**
   * Persists every value typed but not yet saved. Pay Now awaits this before
   * the cart's requirements are read, so a field the shopper never left still
   * reaches the cart before the card is charged.
   *
   * @returns whether the cart now holds what the fields show — false when a
   *   write failed or was refused, and the payment must not go ahead.
   */
  flush: () => Promise<boolean>;
}

export type OrderFieldsSaveResult =
  | { success: true }
  | { success: false; fieldErrors: Record<string, string[]> };

interface OrderFieldsSectionProps {
  ref?: Ref<OrderFieldsSectionHandle>;
  definitions: CustomFieldDefinition[];
  /** Saved values by `full_key`. */
  initialValues: Record<string, CustomFieldValue>;
  onSave: (entries: CustomFieldEntry[]) => Promise<OrderFieldsSaveResult>;
  processing?: boolean;
  /** Unmet requirements by `full_key`, from the last Pay Now. */
  errors?: Record<string, string[]>;
}

/**
 * The order fields the merchant asks shoppers to fill in — a gift message, a
 * delivery date. A required one is a checkout requirement the server refuses
 * completion without, so it has to be asked for, and saved, before payment.
 */
export function OrderFieldsSection({
  ref,
  definitions,
  initialValues,
  onSave,
  processing,
  errors,
}: OrderFieldsSectionProps): ReactNode {
  const t = useTranslations("checkout");
  const tc = useTranslations("common");

  const [values, setValues] = useState(initialValues);
  const [saving, setSaving] = useState(false);
  // What the server refused, until the shopper changes that field.
  const [refused, setRefused] = useState<Record<string, string[]>>({});

  // Read by the save loop, which runs across renders. Updated together with
  // the state so a change saved straight away (a checkbox, a select) is sent
  // with the value just picked.
  const valuesRef = useRef(values);
  const savedRef = useRef<Record<string, string>>(
    Object.fromEntries(
      Object.entries(initialValues).map(([key, value]) => [
        key,
        valueSignature(value),
      ]),
    ),
  );
  const queueRef = useRef<Promise<boolean> | null>(null);

  const save = useCallback((): Promise<boolean> => {
    const write = async (): Promise<boolean> => {
      const pending = () =>
        definitions.filter(
          (definition) =>
            valueSignature(valuesRef.current[definition.full_key]) !==
            (savedRef.current[definition.full_key] ?? ""),
        );

      let dirty = pending();
      if (dirty.length === 0) return true;

      setSaving(true);
      try {
        // Goes round again when a field moved while the write was in flight,
        // so success means the cart holds what the fields show now.
        while (dirty.length > 0) {
          const sent = dirty.map((definition) => ({
            definition,
            value: valuesRef.current[definition.full_key] ?? "",
          }));
          const result = await onSave(
            sent.map(({ definition, value }) => ({
              key: definition.full_key,
              value: toApiValue(definition, value),
            })),
          );
          if (!result.success) {
            // The write may have reached the cart even though it failed, so
            // what the cart holds for these fields is unknown: the next save
            // sends them again, even when they read as before.
            const refusedNow: Record<string, string[]> = {};
            for (const { definition, value } of sent) {
              const key = definition.full_key;
              savedRef.current[key] = UNKNOWN_SAVED;
              // A refusal is for the value sent, not one typed since.
              if (
                result.fieldErrors[key] &&
                valueSignature(valuesRef.current[key]) === valueSignature(value)
              ) {
                refusedNow[key] = result.fieldErrors[key];
              }
            }
            setRefused((current) => ({ ...current, ...refusedNow }));
            return false;
          }
          for (const { definition, value } of sent) {
            savedRef.current[definition.full_key] = valueSignature(value);
          }
          setRefused((current) => {
            const next = { ...current };
            for (const { definition } of sent) delete next[definition.full_key];
            return next;
          });
          dirty = pending();
        }
        return true;
      } finally {
        setSaving(false);
      }
    };

    // Queued behind a write in flight rather than racing it, so the cart ends
    // up holding the values last typed.
    const result = queueRef.current?.then(write) ?? write();
    queueRef.current = result.catch(() => false);
    return result;
  }, [definitions, onSave]);

  useImperativeHandle(ref, () => ({ flush: save }), [save]);

  const setFieldValue = (key: string, value: CustomFieldValue) => {
    valuesRef.current = { ...valuesRef.current, [key]: value };
    setValues(valuesRef.current);
    if (refused[key]) {
      setRefused(({ [key]: _cleared, ...rest }) => rest);
    }
  };

  const setAndSave = (key: string, value: CustomFieldValue) => {
    setFieldValue(key, value);
    void save();
  };

  return (
    <section className="space-y-5">
      <CheckoutSectionHeader
        title={t("orderDetails")}
        action={
          saving && (
            <span className="flex items-center gap-1.5 text-sm font-light text-muted-foreground">
              <Loader2
                aria-hidden="true"
                className="h-3 w-3 animate-spin motion-reduce:animate-none"
              />
              {tc("saving")}
            </span>
          )
        }
      />

      <div className="space-y-4">
        {definitions.map((definition) => {
          const key = definition.full_key;
          const value = values[key];
          // A requirement stops showing once the field is filled in: Pay Now
          // saves it and asks the cart again.
          const messages = [
            ...(refused[key] ?? []),
            ...(isFilled(value) ? [] : (errors?.[key] ?? [])),
          ];
          return (
            <OrderField
              key={definition.id}
              definition={definition}
              value={value}
              errors={messages}
              disabled={processing}
              onChange={(next) => setFieldValue(key, next)}
              onCommit={(next) => setAndSave(key, next)}
              onBlur={save}
            />
          );
        })}
      </div>
    </section>
  );
}

interface OrderFieldProps {
  definition: CustomFieldDefinition;
  value: CustomFieldValue | undefined;
  errors: string[];
  disabled?: boolean;
  /** A change saved when the shopper leaves the field (typing). */
  onChange: (value: CustomFieldValue) => void;
  /** A change saved at once (a click). */
  onCommit: (value: CustomFieldValue) => void;
  onBlur: () => void;
}

function OrderField({
  definition,
  value,
  errors,
  disabled,
  onChange,
  onCommit,
  onBlur,
}: OrderFieldProps): ReactNode {
  const t = useTranslations("checkout");
  const id = `order-field-${definition.id}`;
  const errorId = `${id}-errors`;
  const { required, min, max, multiple, choices } = definition.validations;
  const invalid = errors.length > 0;
  const a11y = {
    "aria-invalid": invalid || undefined,
    "aria-describedby": invalid ? errorId : undefined,
  };
  const label = required
    ? definition.label
    : t("optionalField", { label: definition.label });
  const text = typeof value === "string" ? value : "";
  // A date-time is held as the stored instant and shown in the shopper's time
  // zone, which only the browser knows — so the server renders it empty.
  const hydrated = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  const isDateTime = definition.field_type === "date_time";
  const shown = isDateTime
    ? hydrated && text
      ? toDateTimeLocal(text)
      : ""
    : text;
  const typed = (next: string) =>
    onChange(isDateTime ? fromDateTimeLocal(next) : next);

  const errorList = invalid && (
    <div id={errorId} className="mt-2">
      {errors.map((error, index) => (
        <p key={index} className="text-sm font-light text-destructive">
          {error}
        </p>
      ))}
    </div>
  );

  if (definition.field_type === "boolean") {
    return (
      <div>
        <div className="flex items-center gap-3">
          <Checkbox
            id={id}
            checked={value === true}
            onCheckedChange={(checked) => onCommit(checked === true)}
            disabled={disabled}
            required={required}
            {...a11y}
          />
          <Label
            htmlFor={id}
            className="text-sm leading-5 normal-case text-foreground"
          >
            {label}
          </Label>
        </div>
        {errorList}
      </div>
    );
  }

  if (definition.field_type === "choice" && multiple) {
    const chosen = Array.isArray(value) ? value : [];
    return (
      <fieldset {...a11y}>
        <legend className="mb-2 text-sm font-normal text-foreground">
          {label}
        </legend>
        <div className="space-y-3">
          {choices.map((choice) => {
            const choiceId = `${id}-${choice.value}`;
            return (
              <div key={choice.value} className="flex items-center gap-3">
                <Checkbox
                  id={choiceId}
                  checked={chosen.includes(choice.value)}
                  onCheckedChange={(checked) =>
                    onCommit(
                      checked === true
                        ? [...chosen, choice.value]
                        : chosen.filter((v) => v !== choice.value),
                    )
                  }
                  disabled={disabled}
                />
                <Label
                  htmlFor={choiceId}
                  className="text-sm leading-5 normal-case text-foreground"
                >
                  {choice.label || choice.value}
                </Label>
              </div>
            );
          })}
        </div>
        {errorList}
      </fieldset>
    );
  }

  let control: ReactNode;
  switch (definition.field_type) {
    case "choice":
      control = (
        <NativeSelect
          id={id}
          className="w-full [&_select]:text-base [&_select]:leading-5 [&_select]:normal-case"
          value={text}
          onChange={(e) => onCommit(e.target.value)}
          disabled={disabled}
          required={required}
          {...a11y}
        >
          <NativeSelectOption value="">{t("selectOption")}</NativeSelectOption>
          {choices.map((choice) => (
            <NativeSelectOption key={choice.value} value={choice.value}>
              {choice.label || choice.value}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      );
      break;
    case "long_text":
      control = (
        <Textarea
          id={id}
          rows={3}
          className="bg-background px-4 py-3"
          value={text}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          disabled={disabled}
          required={required}
          minLength={typeof min === "number" ? min : undefined}
          maxLength={typeof max === "number" ? max : undefined}
          {...a11y}
        />
      );
      break;
    default: {
      const inputType =
        definition.field_type === "number"
          ? "number"
          : definition.field_type === "date"
            ? "date"
            : definition.field_type === "date_time"
              ? "datetime-local"
              : "text";
      const lengthRules =
        definition.field_type === "short_text"
          ? {
              minLength: typeof min === "number" ? min : undefined,
              maxLength: typeof max === "number" ? max : undefined,
            }
          : {};
      // A date's bounds are ISO dates the date input takes as they are.
      const rangeRules =
        definition.field_type === "number" || definition.field_type === "date"
          ? { min: min ?? undefined, max: max ?? undefined }
          : {};
      control = (
        <Input
          id={id}
          className={checkoutFieldClassName}
          type={inputType}
          inputMode={inputType === "number" ? "decimal" : undefined}
          step={inputType === "number" ? "any" : undefined}
          value={shown}
          onChange={(e) => typed(e.target.value)}
          onBlur={onBlur}
          disabled={disabled}
          required={required}
          {...lengthRules}
          {...rangeRules}
          {...a11y}
        />
      );
    }
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {control}
      {errorList}
    </div>
  );
}

interface OrderFieldsUnavailableProps {
  /** Unmet order-field requirements from the last Pay Now. */
  errors?: string[];
  onRetry: () => Promise<void>;
}

/**
 * Stands in for the order fields when they could not be read, so a field the
 * merchant requires is never silently left out of checkout.
 */
export function OrderFieldsUnavailable({
  errors,
  onRetry,
}: OrderFieldsUnavailableProps): ReactNode {
  const t = useTranslations("checkout");
  const [retrying, startRetry] = useTransition();

  return (
    <section className="space-y-5">
      <CheckoutSectionHeader title={t("orderDetails")} />
      <div
        role="alert"
        className="border border-destructive bg-muted px-4 py-3 text-body font-light text-destructive"
      >
        <p>{t("orderDetailsLoadFailed")}</p>
        {errors?.map((error, index) => (
          <p key={index}>{error}</p>
        ))}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-3"
          disabled={retrying}
          onClick={() => startRetry(onRetry)}
        >
          {retrying && <Loader2 className="h-3 w-3 animate-spin" />}
          {t("tryAgain")}
        </Button>
      </div>
    </section>
  );
}
