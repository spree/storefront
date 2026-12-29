"use client";

import type { CustomFieldDefinition } from "@spree/sdk";
import { useTranslations } from "next-intl";
import {
  type ReactNode,
  type Ref,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { CheckoutSectionHeader } from "@/components/checkout/CheckoutSection";
import { CustomFieldInput } from "@/components/custom-fields/CustomFieldInput";
import { CustomFieldsUnavailable } from "@/components/custom-fields/CustomFieldsUnavailable";
import { readUnusableDates } from "@/components/custom-fields/unusable-dates";
import { Loader2 } from "@/components/ui/icons";
import {
  type CustomFieldEntry,
  type CustomFieldValue,
  toApiValue,
  valueSignature,
} from "@/lib/custom-fields";

// What a field's saved value reads as after a write whose outcome is unknown:
// it matches no value, so the next save sends that field again.
const UNKNOWN_SAVED = "\u0000unknown";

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
  const tf = useTranslations("customFields");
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
      const found = readUnusableDates(fieldsRef.current, definitions);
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
                  ? tf("invalidDateTime")
                  : tf("invalidDate"),
              ]
            : [
                ...(refused[key] ?? []),
                ...(answerOf(value) === answerOf(refusal.answers[key])
                  ? (errors?.[key] ?? [])
                  : []),
              ];
          return (
            <CustomFieldInput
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

  return (
    <section className="space-y-5">
      <CheckoutSectionHeader title={t("orderDetails")} />
      <CustomFieldsUnavailable
        message={t("orderDetailsLoadFailed")}
        errors={errors}
        onRetry={onRetry}
      />
    </section>
  );
}
