"use client";

import type { CustomFieldDefinition } from "@spree/sdk";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import {
  type ReactNode,
  type Ref,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
  useTransition,
} from "react";
import { flushSync } from "react-dom";
import {
  CheckoutSectionHeader,
  checkoutFieldClassName,
} from "@/components/checkout/CheckoutSection";
import { NativeOrderDateField } from "@/components/checkout/NativeOrderDateField";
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
import {
  type CustomFieldEntry,
  type CustomFieldValue,
  toApiValue,
  valueSignature,
} from "@/lib/checkout";

// What a field's saved value reads as after a write whose outcome is unknown:
// it matches no value, so the next save sends that field again.
const UNKNOWN_SAVED = "\u0000unknown";

// Only a store that asks for a date downloads the calendar. It renders in the
// browser alone, which knows the shopper's time zone.
const OrderDateField = dynamic(
  () =>
    import("@/components/checkout/OrderDateField").then(
      (module) => module.OrderDateField,
      () => NativeOrderDateField,
    ),
  {
    ssr: false,
    loading: () => <div className="h-12 border border-border bg-muted" />,
  },
);

function isDateField(definition: CustomFieldDefinition): boolean {
  return (
    definition.field_type === "date" || definition.field_type === "date_time"
  );
}

/**
 * Whether a date shows something the section does not hold: text that is no
 * date, one out of bounds, or a date without its time. The date inputs keep
 * their last good value then, and report the rest as a custom error.
 */
function showsUnusableDate(field: Element): boolean {
  return (
    field.querySelector("[data-incomplete]") !== null ||
    [...field.querySelectorAll("input")].some(
      (input) => input.validity.customError || input.validity.badInput,
    )
  );
}

/** A value to compare as an answer: a cleared box says what an untouched one does. */
function answerOf(value: CustomFieldValue | undefined): string {
  return value === false ? "" : valueSignature(value);
}

export interface OrderFieldsSectionHandle {
  /**
   * Persists every value typed but not yet saved. Pay Now awaits this before
   * the cart's requirements are read, so a field the shopper never left still
   * reaches the cart before the card is charged.
   *
   * @returns whether the cart now holds what the fields show — false when a
   *   write failed or was refused, or a date is not finished, and the payment
   *   must not go ahead.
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
  /** The country in the URL. */
  country: string;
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
  country,
  processing,
  errors,
}: OrderFieldsSectionProps): ReactNode {
  const t = useTranslations("checkout");
  const tc = useTranslations("common");

  const [values, setValues] = useState(initialValues);
  const [saving, setSaving] = useState(false);
  // What the server refused, until the shopper changes that field.
  const [refused, setRefused] = useState<Record<string, string[]>>({});
  // The values the cart holds, and those it held when `errors` came, which are
  // the answers they are about.
  const [saved, setSaved] = useState(initialValues);
  const [refusal, setRefusal] = useState({ errors, answers: initialValues });
  if (refusal.errors !== errors) setRefusal({ errors, answers: saved });
  // Dates found unusable by the last flush, until the shopper edits them.
  const [unusable, setUnusable] = useState<ReadonlySet<string>>(new Set());
  const fieldsRef = useRef<HTMLDivElement>(null);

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

  const pending = useCallback(
    (): CustomFieldDefinition[] =>
      definitions.filter(
        (definition) =>
          valueSignature(valuesRef.current[definition.full_key]) !==
          (savedRef.current[definition.full_key] ?? ""),
      ),
    [definitions],
  );

  const save = useCallback((): Promise<boolean> => {
    const write = async (): Promise<boolean> => {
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
          setSaved((current) => ({
            ...current,
            ...Object.fromEntries(
              sent.map(({ definition, value }) => [definition.full_key, value]),
            ),
          }));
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
  }, [onSave, pending]);

  const flush = useCallback(async (): Promise<boolean> => {
    // Reads the dates on screen, and reports whether all of them can be used.
    const readDates = (): boolean => {
      const dates = [...(fieldsRef.current?.children ?? [])]
        .map((field, index) => ({ field, definition: definitions[index] }))
        .filter(({ definition }) => isDateField(definition));
      // A date input reads its text when focus leaves it, and pressing Pay Now
      // does not always move focus. Rendered at once for the check below.
      const focused = document.activeElement;
      if (
        focused instanceof HTMLElement &&
        dates.some(({ field }) => field.contains(focused))
      ) {
        flushSync(() => focused.blur());
      }
      const found = dates
        .filter(({ field }) => showsUnusableDate(field))
        .map(({ definition }) => definition.full_key);
      setUnusable(new Set(found));
      return found.length === 0;
    };

    let usable = readDates();
    // The fields stay open while a save runs, so the dates are read last, with
    // nothing awaited after, and a value changed meanwhile is saved too.
    do {
      if (!(await save())) return false;
      usable = readDates();
    } while (pending().length > 0);
    return usable;
  }, [definitions, pending, save]);

  useImperativeHandle(ref, () => ({ flush }), [flush]);

  const clearUnusable = (key: string) => {
    if (!unusable.has(key)) return;
    setUnusable(new Set([...unusable].filter((other) => other !== key)));
  };

  const setFieldValue = (key: string, value: CustomFieldValue) => {
    valuesRef.current = { ...valuesRef.current, [key]: value };
    setValues(valuesRef.current);
    clearUnusable(key);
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

      <div ref={fieldsRef} className="space-y-4">
        {definitions.map((definition) => {
          const key = definition.full_key;
          const value = values[key];
          // A requirement is about the value the cart holds, a filled in one
          // included, so it stops showing once the shopper changes that: Pay
          // Now saves the new value and asks the cart again.
          const messages = unusable.has(key)
            ? [
                definition.field_type === "date_time"
                  ? t("invalidDateTime")
                  : t("invalidDate"),
              ]
            : [
                ...(refused[key] ?? []),
                ...(answerOf(value) === answerOf(refusal.answers[key])
                  ? (errors?.[key] ?? [])
                  : []),
              ];
          return (
            <OrderField
              key={definition.id}
              definition={definition}
              value={value}
              errors={messages}
              country={country}
              onInput={() => clearUnusable(key)}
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
  country: string;
  disabled?: boolean;
  /** Anything typed, before it amounts to a value. */
  onInput: () => void;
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
  country,
  disabled,
  onInput,
  onChange,
  onCommit,
  onBlur,
}: OrderFieldProps): ReactNode {
  const t = useTranslations("checkout");
  const id = `order-field-${definition.id}`;
  const errorId = `${id}-errors`;
  const { required, min, max, multiple, choices } = definition.validations;
  const invalid = errors.length > 0;
  // Left out rather than undefined, which would override what a date picker
  // says of its own text.
  const a11y = invalid
    ? { "aria-invalid": true as const, "aria-describedby": errorId }
    : {};
  const label = required
    ? definition.label
    : t("optionalField", { label: definition.label });
  const text = typeof value === "string" ? value : "";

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
    case "date":
    case "date_time":
      control = (
        <OrderDateField
          id={id}
          definition={definition}
          value={text}
          country={country}
          onChange={onChange}
          onCommit={onCommit}
          onBlur={onBlur}
          disabled={disabled}
          {...a11y}
        />
      );
      break;
    default: {
      const inputType = definition.field_type === "number" ? "number" : "text";
      const lengthRules =
        definition.field_type === "short_text"
          ? {
              minLength: typeof min === "number" ? min : undefined,
              maxLength: typeof max === "number" ? max : undefined,
            }
          : {};
      const rangeRules =
        definition.field_type === "number"
          ? { min: min ?? undefined, max: max ?? undefined }
          : {};
      control = (
        <Input
          id={id}
          className={checkoutFieldClassName}
          type={inputType}
          inputMode={inputType === "number" ? "decimal" : undefined}
          step={inputType === "number" ? "any" : undefined}
          value={text}
          onChange={(e) => onChange(e.target.value)}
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
    <div className="space-y-2" onInput={onInput}>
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
