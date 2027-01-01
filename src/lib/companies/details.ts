import type { CustomFieldEntry } from "@/lib/custom-fields";
import type { TaxNumber } from "./tax";

/** What a buyer entered about a company to register. */
export interface CompanyDetails {
  name: string;
  /** The company fields filled in, as the API takes them. */
  customFields: CustomFieldEntry[];
  /** Left out when the buyer gave none. */
  taxNumber?: TaxNumber;
}
