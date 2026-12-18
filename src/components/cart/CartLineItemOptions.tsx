import type { LineItem } from "@spree/sdk";

type CartDisplayOption = {
  id: string;
  label: string;
  isColor: boolean;
  colorCode: string | null;
};

const COLOR_OPTION = /colou?r/i;

/**
 * A line's option values in their position order. Falls back to splitting
 * `options_text` ("Size: M, Color: Red") when the line carries no values.
 */
export function getCartDisplayOptions(
  item: Pick<LineItem, "option_values" | "options_text">,
): CartDisplayOption[] {
  const optionValues = item.option_values ?? [];
  if (optionValues.length > 0) {
    return [...optionValues]
      .sort((first, second) => first.position - second.position)
      .map((optionValue) => ({
        id: optionValue.id,
        label: optionValue.label || optionValue.name,
        isColor:
          Boolean(optionValue.color_code) ||
          COLOR_OPTION.test(
            optionValue.option_type_name || optionValue.option_type_label,
          ),
        colorCode: optionValue.color_code,
      }));
  }

  return (item.options_text ?? "").split(",").flatMap((text, index) => {
    const [rawType, ...rawLabel] = text.trim().split(":");
    const hasType = rawLabel.length > 0;
    const label = (hasType ? rawLabel.join(":") : rawType).trim();
    if (!label) return [];
    const typeLabel = hasType ? rawType.trim() : "";
    return [
      {
        id: `${index}-${typeLabel}-${label}`,
        label,
        isColor: COLOR_OPTION.test(typeLabel),
        colorCode: null,
      },
    ];
  });
}

export function CartLineItemOptions({
  item,
  className,
  optionClassName,
}: {
  item: Pick<LineItem, "option_values" | "options_text">;
  className: string;
  optionClassName: string;
}) {
  const options = getCartDisplayOptions(item);
  if (options.length === 0) return null;

  return (
    <p className={className}>
      {options.map((option, index) => (
        <span className={optionClassName} key={option.id}>
          {index > 0 && <span aria-hidden="true">|</span>}
          {option.isColor && (
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full border border-border bg-muted"
              style={
                option.colorCode
                  ? { backgroundColor: option.colorCode }
                  : undefined
              }
            />
          )}
          <span>{option.label}</span>
        </span>
      ))}
    </p>
  );
}
