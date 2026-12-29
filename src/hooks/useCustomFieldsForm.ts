import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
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
    const next = await read();
    // Fields already on screen are worth more than none.
    if (!next.failed) setFields(next);
  };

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
        return changedEntries(fields, editsRef.current);

      setErrors(
        Object.fromEntries(
          definitions
            .filter(({ full_key }) => unusable.includes(full_key))
            .map(({ full_key, field_type }) => [
              full_key,
              [
                t(
                  field_type === "date_time"
                    ? "invalidDateTime"
                    : "invalidDate",
                ),
              ],
            ]),
        ),
      );
      const first = definitions.findIndex(({ full_key }) =>
        unusable.includes(full_key),
      );
      containerRef.current?.children[first]?.querySelector("input")?.focus();
      return null;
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
