import type { CustomFieldEntry } from "@/lib/custom-fields";

/** What a buyer entered about a company they have yet to register. */
export interface CompanyDetails {
  name: string;
  /** The company fields filled in, as the API takes them. */
  customFields: CustomFieldEntry[];
}

/** Company details kept until the customer they belong to can sign in. */
export interface CompanyDraft extends CompanyDetails {
  customerId: string;
}

/**
 * How long a draft may be. A browser drops a cookie over 4096 bytes, its name
 * and attributes included, without telling anyone.
 */
const MAX_DRAFT_LENGTH = 3500;

/** The draft as a cookie's value, or null when it is too long for one. */
export function encodeCompanyDraft(draft: CompanyDraft): string | null {
  const value = Buffer.from(JSON.stringify(draft)).toString("base64url");
  return value.length <= MAX_DRAFT_LENGTH ? value : null;
}

/** Reads a draft back, or null for a value that holds none. */
export function decodeCompanyDraft(
  value: string | undefined,
): CompanyDraft | null {
  if (!value) return null;
  try {
    const draft: unknown = JSON.parse(
      Buffer.from(value, "base64url").toString(),
    );
    return isCompanyDraft(draft) ? draft : null;
  } catch {
    return null;
  }
}

function isCompanyDraft(value: unknown): value is CompanyDraft {
  if (!value || typeof value !== "object") return false;
  const { customerId, name, customFields } = value as Partial<CompanyDraft>;
  return (
    typeof customerId === "string" &&
    typeof name === "string" &&
    Array.isArray(customFields) &&
    customFields.every(
      (entry) =>
        !!entry &&
        typeof entry.key === "string" &&
        (typeof entry.value === "string" ||
          typeof entry.value === "boolean" ||
          (Array.isArray(entry.value) &&
            entry.value.every((choice) => typeof choice === "string"))),
    )
  );
}
