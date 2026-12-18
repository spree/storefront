import type { CustomField } from "@spree/sdk";
import { useTranslations } from "next-intl";

interface ProductCustomFieldsProps {
  customFields?: Array<CustomField>;
}

function renderBooleanValue(
  value: unknown,
  t: ReturnType<typeof useTranslations<"products">>,
): React.ReactNode {
  return value ? t("yes") : t("no");
}

function renderValue(
  field: CustomField,
  t: ReturnType<typeof useTranslations<"products">>,
): React.ReactNode {
  switch (field.field_type) {
    case "boolean":
      return renderBooleanValue(field.value, t);
    case "json":
      return typeof field.value === "string"
        ? field.value
        : JSON.stringify(field.value);
    case "rich_text":
      // Value is admin-authored HTML from the Spree CMS backend (trusted source)
      return <span dangerouslySetInnerHTML={{ __html: field.value ?? "" }} />;
    case "short_text":
    case "long_text":
    case "number":
      return String(field.value);
    default:
      return String(field.value);
  }
}

/**
 * The product's custom fields as rows of a `<dl>`: the product page lists
 * them in its Details panel, after the SKU and options.
 */
export function ProductCustomFields({
  customFields,
}: ProductCustomFieldsProps): React.JSX.Element | null {
  const t = useTranslations("products");

  if (!customFields || customFields.length === 0) {
    return null;
  }

  return (
    <>
      {customFields.map((field) => (
        <div
          key={field.id}
          className="grid grid-cols-2 items-start gap-x-6 py-3"
        >
          <dt className="text-body text-muted-foreground">{field.label}</dt>
          <dd className="min-w-0 text-right text-body text-foreground wrap-anywhere">
            {renderValue(field, t)}
          </dd>
        </div>
      ))}
    </>
  );
}
