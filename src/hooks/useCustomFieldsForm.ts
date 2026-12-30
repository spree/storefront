import type { CustomFieldDefinition } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { type FormEvent, useRef, useState } from "react";
import {
  isDateField,
  readUnusableDates,
} from "@/components/custom-fields/unusable-dates";
import {
  type CustomFieldEntry,
  type CustomFieldValue,
  isFilled,
  type ShopperFields,
  toApiValue,
  valueSignature,
} from "@/lib/custom-fields";

type Values = Record<string, CustomFieldValue>;

/**
 * What the shopper changed, less the choices the store has stopped offering
 * since: those have no input any more, and a write that names one is refused.
 */
function offeredEdits(fields: ShopperFields, edits: Values): Values {
  return Object.fromEntries(
    fields.definitions.flatMap(
      ({ full_key, field_type, validations }): [string, CustomFieldValue][] => {
        const edit = edits[full_key];
        if (edit === undefined) return [];
        if (field_type !== "choice" || edit === "") return [[full_key, edit]];
        const offered = (value: string) =>
          validations.choices.some((choice) => choice.value === value);
        if (Array.isArray(edit)) return [[full_key, edit.filter(offered)]];
        return offered(String(edit)) ? [[full_key, edit]] : [];
      },
    ),
  );
}

/** The answers that differ from what is saved, as the API takes them. */
function changedEntries(fields: ShopperFields, typed: Values) {
  const edits = { ...untickedBoxes(fields), ...offeredEdits(fields, typed) };
  return fields.definitions.flatMap((definition): CustomFieldEntry[] => {
    const key = definition.full_key;
    const edit = edits[key];
    return edit === undefined ||
      valueSignature(edit) === valueSignature(fields.values[key])
      ? []
      : [{ key, value: toApiValue(definition, edit) }];
  });
}

/**
 * A required checkbox nobody touched, as the "no" it shows: the store refuses
 * a required field that is left out.
 */
function untickedBoxes(fields: ShopperFields): Values {
  return Object.fromEntries(
    fields.definitions
      .filter(
        ({ field_type, full_key, validations }) =>
          field_type === "boolean" &&
          validations.required &&
          fields.values[full_key] === undefined,
      )
      .map(({ full_key }) => [full_key, false]),
  );
}

/**
 * Custom fields that are sent with the rest of a form, such as registration.
 * Render them with `<CustomFields form={…} />`.
 *
 * @param initial the fields as the server read them. A later server render
 *   replaces them and keeps what the shopper has typed.
 * @param read reads the fields again.
 * @param typed answers to start from that are not saved yet, by `full_key`.
 */
export function useCustomFieldsForm(
  initial: ShopperFields,
  read: () => Promise<ShopperFields>,
  typed: Values = {},
) {
  const t = useTranslations("customFields");
  const [source, setSource] = useState(initial);
  const [{ fields, rendered, rereadFailed }, setShown] = useState({
    fields: initial,
    // The last server render whose fields were used.
    rendered: initial,
    // Reading the fields again failed while the earlier ones are still shown.
    rereadFailed: false,
  });
  if (source !== initial) {
    setSource(initial);
    if (!initial.failed) {
      setShown({ fields: initial, rendered: initial, rereadFailed: false });
    } else if (!initial.stale) {
      // Fields that are only stale failed for want of a renewed session, which
      // the next save renews: nothing to report.
      setShown((current) => ({ ...current, rereadFailed: true }));
    }
  }
  // Only what the shopper changed. The ref is read when the form is sent,
  // right after a date still focused has reported its value.
  const [edits, setEdits] = useState<Values>(typed);
  const editsRef = useRef(edits);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const containerRef = useRef<HTMLDivElement>(null);

  const updateEdits = (next: Values): void => {
    editsRef.current = next;
    setEdits(next);
  };

  const clearErrors = (key: string): void =>
    setErrors(({ [key]: _cleared, ...rest }) => rest);

  // The read under way. Only the latest one may change what is shown.
  const readRef = useRef<symbol | null>(null);

  const reload = async (): Promise<void> => {
    const thisRead = Symbol("read");
    readRef.current = thisRead;
    // The request itself can fail too, such as offline.
    const next = await read().catch(() => null);
    if (readRef.current !== thisRead) return;
    readRef.current = null;

    setShown((current) => {
      // The server has rendered newer fields since this read began.
      if (current.rendered !== rendered) return current;
      if (next && !next.failed) {
        return { ...current, fields: next, rereadFailed: false };
      }
      // Fields already on screen are worth more than none, so they stay, with
      // the offer to try again.
      return {
        ...current,
        fields: { ...current.fields, stale: false },
        rereadFailed: true,
      };
    });
  };

  const unusableDateError = (definition: CustomFieldDefinition): string[] => [
    t(
      definition.field_type === "date_time" ? "invalidDateTime" : "invalidDate",
    ),
  ];

  const focusField = (key: string): void => {
    const index = fields.definitions.findIndex((d) => d.full_key === key);
    containerRef.current?.children[index]
      ?.querySelector<HTMLElement>("input, select, textarea, [role=checkbox]")
      ?.focus();
  };

  return {
    fields,
    values: { ...fields.values, ...offeredEdits(fields, edits) },
    errors,
    rereadFailed,
    containerRef,
    clearErrors,
    reload,
    setValue: (key: string, value: CustomFieldValue): void => {
      updateEdits({ ...editsRef.current, [key]: value });
      clearErrors(key);
    },
    /**
     * Whether there may be something to save. A date can hold text that is
     * no value yet, which only sending the form reports.
     */
    canSave:
      changedEntries(fields, edits).length > 0 ||
      fields.definitions.some(isDateField),
    /**
     * What to send as `custom_fields`, or `null` when a date on screen is not
     * finished: its error then shows and it takes the focus.
     */
    collect: (): CustomFieldEntry[] | null => {
      const { definitions } = fields;
      const unusable = readUnusableDates(containerRef.current, definitions);
      if (unusable.length === 0)
        return changedEntries(fields, editsRef.current);

      setErrors(
        Object.fromEntries(
          definitions
            .filter(({ full_key }) => unusable.includes(full_key))
            .map((definition) => [
              definition.full_key,
              unusableDateError(definition),
            ]),
        ),
      );
      const first = definitions.findIndex(({ full_key }) =>
        unusable.includes(full_key),
      );
      containerRef.current?.children[first]?.querySelector("input")?.focus();
      return null;
    },
    /**
     * Whether every required field has an answer; those without one say so and
     * the first takes the focus. The browser checks most of them itself, but
     * not a group of checkboxes. An unticked box is an answer.
     */
    requireAnswers: (): boolean => {
      const answers = {
        ...fields.values,
        ...offeredEdits(fields, editsRef.current),
      };
      const missing = fields.definitions.filter(
        ({ field_type, full_key, validations }) =>
          validations.required &&
          field_type !== "boolean" &&
          !isFilled(answers[full_key]),
      );
      if (missing.length === 0) return true;

      setErrors(
        Object.fromEntries(
          missing.map(({ full_key }) => [full_key, [t("required")]]),
        ),
      );
      focusField(missing[0].full_key);
      return false;
    },
    /**
     * The browser refuses to send a form with an unusable date before
     * `collect` can, and says so with the date input's own message, which is
     * always English. Shows the translated one beside the field instead.
     */
    onInvalid: (event: FormEvent<HTMLElement>): void => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || !input.validity.customError)
        return;
      const index = [...(containerRef.current?.children ?? [])].findIndex(
        (field) => field.contains(input),
      );
      const definition = fields.definitions[index];
      if (!definition) return;

      event.preventDefault();
      setErrors((current) => ({
        ...current,
        [definition.full_key]: unusableDateError(definition),
      }));
      // The browser focuses the first refused control, unless it is this one.
      const first = [...(input.form?.elements ?? [])].find(
        (element) =>
          (element as HTMLInputElement).willValidate &&
          !(element as HTMLInputElement).validity.valid,
      );
      if (first === input) input.focus();
    },
    /** The form was saved with these entries, so the store holds them. */
    markSaved: (entries: CustomFieldEntry[]): void => {
      const saved = Object.fromEntries(
        entries.map(({ key, value }) => [key, value]),
      );
      setShown((current) => ({
        ...current,
        fields: {
          ...current.fields,
          values: { ...current.fields.values, ...saved },
        },
      }));
      updateEdits({});
      setErrors({});
      // A read that began before the save may hold what was saved before it.
      if (readRef.current) void reload();
    },
    /** Shows what the store refused beside each field. */
    refuse: ({
      fieldErrors = {},
      fieldsChanged,
    }: {
      fieldErrors?: Record<string, string[]>;
      fieldsChanged?: boolean;
    }): void => {
      setErrors(fieldErrors);
      const shown = new Set(fields.definitions.map((d) => d.full_key));
      // The store asks for other fields than the ones on screen.
      if (
        fieldsChanged ||
        Object.keys(fieldErrors).some((key) => !shown.has(key))
      ) {
        void reload();
      }
    },
  };
}

export type CustomFieldsForm = ReturnType<typeof useCustomFieldsForm>;
