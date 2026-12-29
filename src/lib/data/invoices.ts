"use server";

import {
  type AddressCreateParams,
  type Invoice,
  type InvoiceRequest,
  type OrderDocument,
  SpreeError,
} from "@spree/sdk";
import { revalidatePath } from "next/cache";
import { MAX_ORDER_DOCUMENT_BYTES } from "@/lib/constants/order-documents";
import { getClient, withAuthRefresh } from "@/lib/spree";
import { isPlausibleTaxId, normalizeTaxId } from "@/lib/utils/vat";
import { actionResult, withFallback } from "./utils";

const ACCOUNT = "/[country]/[locale]/(storefront)/account/(authenticated)";

/** Reads the order again on the pages that show it. */
function revalidateOrderPages(): void {
  revalidatePath(`${ACCOUNT}/orders/[id]`, "page");
  revalidatePath(`${ACCOUNT}/company/[companyId]/orders/[orderId]`, "page");
}

export interface OrderPaperwork {
  invoices: Invoice[];
  documents: OrderDocument[];
  openRequest: InvoiceRequest | null;
  /**
   * False when the invoices or the invoice requests could not be loaded, so
   * the page doesn't offer a request the order may not need or already has.
   */
  canRequestInvoice: boolean;
}

/**
 * One order's invoices, the documents the merchant made visible or the
 * customer added, and whether an invoice request is waiting. Each list loads
 * on its own, so one failing call hides only what depends on it. Null when
 * neither invoices nor documents could be loaded.
 *
 * With a company, an order a colleague placed for it. Its files can be read,
 * but only the buyer may ask for an invoice.
 */
export async function getOrderPaperwork(
  orderId: string,
  companyId?: string,
): Promise<OrderPaperwork | null> {
  return withFallback(
    () =>
      withAuthRefresh(async (options) => {
        const client = getClient();
        const page = { limit: 100 };
        const [invoices, documents, requests] = await Promise.allSettled([
          companyId
            ? client.companies.orders.invoices.list(
                companyId,
                orderId,
                page,
                options,
              )
            : client.orders.invoices.list(orderId, page, options),
          companyId
            ? client.companies.orders.documents.list(
                companyId,
                orderId,
                page,
                options,
              )
            : client.orders.documents.list(orderId, page, options),
          companyId
            ? null
            : client.orders.invoiceRequests.list(orderId, options),
        ]);
        const failures = [invoices, documents, requests].flatMap((result) =>
          result.status === "rejected" ? [result.reason] : [],
        );
        // An expired token goes back to withAuthRefresh, which renews it and
        // loads everything again.
        const expired = failures.find(
          (reason) => reason instanceof SpreeError && reason.status === 401,
        );
        if (expired) throw expired;
        for (const reason of failures) console.error(reason);

        if (invoices.status === "rejected" && documents.status === "rejected") {
          return null;
        }
        return {
          invoices: invoices.status === "fulfilled" ? invoices.value.data : [],
          documents:
            documents.status === "fulfilled" ? documents.value.data : [],
          openRequest:
            requests.status === "fulfilled"
              ? (requests.value?.data.find(
                  (request) => request.status === "open",
                ) ?? null)
              : null,
          canRequestInvoice:
            invoices.status === "fulfilled" &&
            requests.status === "fulfilled" &&
            requests.value !== null,
        };
      }),
    null,
  );
}

/**
 * Asks for an invoice on the order, with the company details to put on it.
 * Without a billing address the invoice goes to the order's own.
 */
export async function requestInvoice(
  orderId: string,
  params: {
    company_name?: string;
    tax_id?: string;
    billing_address?: AddressCreateParams;
  },
) {
  return actionResult(async () => {
    const taxId = normalizeTaxId(params.tax_id ?? "");
    // The form checks this too; this keeps a mistyped number off the invoice
    // when the request comes from elsewhere.
    if (!isPlausibleTaxId(taxId)) {
      throw new Error("Check the VAT number");
    }
    await withAuthRefresh((options) =>
      getClient().orders.invoiceRequests.create(
        orderId,
        {
          company_name: params.company_name?.trim() || null,
          tax_id: taxId || null,
          ...(params.billing_address
            ? { billing_address: params.billing_address }
            : {}),
        },
        options,
      ),
    );
    revalidateOrderPages();
    return {};
  }, "Could not request an invoice");
}

/** Adds the customer's own document, such as their purchase order, to the order. */
export async function uploadOrderDocument(orderId: string, formData: FormData) {
  return actionResult(async () => {
    const file = formData.get("file");
    const label = String(formData.get("label") ?? "").trim();
    if (!(file instanceof File) || file.size === 0) {
      throw new Error("Choose a file to upload");
    }
    if (file.size > MAX_ORDER_DOCUMENT_BYTES) {
      throw new Error("Choose a file up to 4 MB");
    }

    // Two calls, so a token refresh before `create` doesn't store the file twice.
    const client = getClient();
    const upload = await withAuthRefresh((options) =>
      client.orders.documents.upload(
        orderId,
        file,
        { filename: file.name, contentType: file.type },
        options,
      ),
    );
    await withAuthRefresh((options) =>
      client.orders.documents.create(
        orderId,
        { label: label || file.name, file_signed_id: upload.signed_id },
        options,
      ),
    );
    revalidateOrderPages();
    return {};
  }, "Could not upload the document");
}
