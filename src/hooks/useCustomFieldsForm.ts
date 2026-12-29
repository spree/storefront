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
  type ShopperFields,
  toApiValue,
  valueSignature,
} from "@/lib/custom-fields";

type Values = Record<string, CustomFieldValue>;

/** The answers that differ from what is saved, as the API takes them. */
function changedEntries(fields: ShopperFields, edits: Values) {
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
 */
export function useCustomFieldsForm(
  initial: ShopperFields,
  read: () => Promise<ShopperFields>,
) {
  const t = useTranslations("customFields");
  const [source, setSource] = useState(initial);
  const [fields, setFields] = useState(initial);
  if (source !== initial) {
    setSource(initial);
    if (!initial.failed) setFields(initial);
  }
  // Only what the shopper changed. The ref is read when the form is sent,
  // right after a date still focused has reported its value.
  const [edits, setEdits] = useState<Values>({});
  const editsRef = useRef(edits);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const containerRef = useRef<HTMLDivElement>(null);

  const updateEdits = (next: Values): void => {
    editsRef.current = next;
    setEdits(next);
  };

  const clearErrors = (key: string): void =>
    setErrors(({ [key]: _cleared, ...rest }) => rest);

  const reload = async (): Promise<void> => {
    try {
      const next = await read();
      // Fields already on screen are worth more than none.
      if (!next.failed) {
        setFields(next);
        return;
      }
    } catch {
      // The request itself failed, such as offline. What is on screen stays,
      // and so does the offer to try again.
    }
    setFields((current) =>
      current.stale ? { ...current, stale: false } : current,
    );
  };

  const unusableDateError = (definition: CustomFieldDefinition): string[] => [
    t(
      definition.field_type === "date_time" ? "invalidDateTime" : "invalidDate",
    ),
  ];

  return {
    fields,
    values: { ...fields.values, ...edits },
    errors,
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
        return changedEntries(fields, {
          ...untickedBoxes(fields),
          ...editsRef.current,
        });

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
    /** The form was saved, so what it shows is what the store holds. */
    markSaved: (): void => {
      const saved = editsRef.current;
      setFields((current) => ({
        ...current,
        values: { ...current.values, ...saved },
      }));
      updateEdits({});
      setErrors({});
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
