import type { Company, TaxExemptionCertificate } from "@spree/sdk";
import { isEuVatCountry } from "@/lib/utils/vat";
import { can } from "./permissions";

/** A tax number to save, as the API takes it. */
export interface TaxNumber {
  kind: string;
  value: string;
}

/**
 * Whether the signed-in customer may change a company's tax numbers and
 * exemption certificates.
 *
 * - `edit`: yes.
 * - `inherited`: the numbers belong to the company this division is part of.
 * - `closed`: the store denied or closed the company.
 * - `read_only`: their role only lets them look.
 */
export type TaxAccess = "edit" | "inherited" | "closed" | "read_only";

export function taxAccess(
  company: Pick<Company, "kind" | "status" | "permissions">,
): TaxAccess {
  if (company.kind !== "company") return "inherited";
  if (company.status === "denied" || company.status === "closed") {
    return "closed";
  }
  return can(company, "write_company_profile") ? "edit" : "read_only";
}

/** The company whose tax details apply: itself, or the one a division is part of. */
export function taxOwner(
  company: Pick<Company, "id" | "name" | "kind" | "ancestors">,
): { id: string; name: string } {
  if (company.kind === "company") return company;
  return (
    company.ancestors.findLast(({ kind }) => kind === "company") ?? company
  );
}

/** What a certificate means for the buyer. */
export type CertificateState = "waiting" | "accepted" | "expired" | "revoked";

export function certificateState(
  certificate: Pick<
    TaxExemptionCertificate,
    "active" | "lapsed" | "status" | "withdrawable"
  >,
): CertificateState {
  if (certificate.active) return "accepted";
  if (certificate.status === "revoked") return "revoked";
  // Also one that expired while it waited: the store can't use it any more.
  if (certificate.lapsed || certificate.status === "expired") return "expired";
  return "waiting";
}

/**
 * The largest certificate document the storefront accepts. Spree takes up to
 * 10 MB, but the file goes through a Server Action, and Vercel caps a
 * function's request body at 4.5 MB, form included.
 */
export const MAX_CERTIFICATE_BYTES = 4 * 1024 * 1024;

/** The document types Spree takes with a certificate, for a file input. */
export const CERTIFICATE_FILE_TYPES = ".pdf,.jpg,.jpeg,.png,.heic,.webp";

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  heic: "image/heic",
  webp: "image/webp",
};

/**
 * The type to declare for a certificate's document. A browser that does not
 * know the extension, often `.heic`, names none, and Spree would refuse it.
 */
export function certificateContentType(file: File): string {
  if (file.type && file.type !== "application/octet-stream") return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return CONTENT_TYPES[extension] ?? file.type;
}

/** The kinds of number most businesses in a country have, by country code. */
const KIND_BY_COUNTRY: Record<string, string> = {
  AU: "au_abn",
  CH: "ch_vat",
  GB: "gb_vat",
  US: "us_ein",
};

/**
 * The kind of tax number a form starts from for a buyer in this country, or
 * "" when only they can tell.
 *
 * @param country the country in the URL.
 */
export function likelyTaxNumberKind(
  kinds: readonly { kind: string }[],
  country: string,
): string {
  if (kinds.length === 1) return kinds[0].kind;
  const code = country.toUpperCase();
  const likely = isEuVatCountry(code) ? "eu_vat" : KIND_BY_COUNTRY[code];
  return kinds.some(({ kind }) => kind === likely) ? likely : "";
}
