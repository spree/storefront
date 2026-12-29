import type { CustomFieldDefinition } from "@spree/sdk";
import { flushSync } from "react-dom";

export function isDateField(definition: CustomFieldDefinition): boolean {
  return (
    definition.field_type === "date" || definition.field_type === "date_time"
  );
}

/**
 * Whether a date shows something the form does not hold: text that is no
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

/**
 * The `full_key` of each date on screen whose text is not the value the form
 * holds, read just before the form is sent.
 *
 * @param container holds one child per definition, in the same order.
 */
export function readUnusableDates(
  container: HTMLElement | null,
  definitions: CustomFieldDefinition[],
): string[] {
  const dates = [...(container?.children ?? [])]
    .map((field, index) => ({ field, definition: definitions[index] }))
    .filter(({ definition }) => isDateField(definition));
  // A date input reads its text when focus leaves it, and sending the form
  // does not always move focus. Rendered at once for the check below.
  const focused = document.activeElement;
  if (
    focused instanceof HTMLElement &&
    dates.some(({ field }) => field.contains(focused))
  ) {
    flushSync(() => focused.blur());
  }
  return dates
    .filter(({ field }) => showsUnusableDate(field))
    .map(({ definition }) => definition.full_key);
}
