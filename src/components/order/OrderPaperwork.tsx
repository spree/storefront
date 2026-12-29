import { type Address, formatMoney } from "@spree/sdk";
import { getTranslations } from "next-intl/server";
import {
  AccountMessage,
  AccountPill,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { Button } from "@/components/ui/button";
import { Clock, Download, FileText } from "@/components/ui/icons";
import { getCountries } from "@/lib/data/countries";
import { getOrderPaperwork } from "@/lib/data/invoices";
import { withFallback } from "@/lib/data/utils";
import { formatDate } from "@/lib/utils/format";
import { DocumentUploadForm, InvoiceRequestForm } from "./OrderPaperworkForms";

/**
 * One order's invoices and documents on the customer's order page. A checkout
 * that reached several sellers shows one of these per seller, because each
 * seller invoices their own order.
 */
export async function OrderPaperwork({
  orderId,
  companyId,
  orderNumber,
  companyName,
  billingAddress,
  forCompany,
  locale,
}: {
  orderId: string;
  /** Set for an order a colleague placed for this company: read only. */
  companyId?: string;
  /** Set when the checkout split, to tell the sellers' orders apart. */
  orderNumber?: string;
  /** The company the order was bought for, to put on a requested invoice. */
  companyName: string | null;
  /** The order's billing address, where a requested invoice goes by default. */
  billingAddress: Address | null;
  /**
   * True when a business bought the order. Only a business has paperwork of
   * its own to add, such as a purchase order, so only it is offered the upload.
   */
  forCompany: boolean;
  locale: string;
}) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "orders",
  });
  const paperwork = await getOrderPaperwork(orderId, companyId);
  if (!paperwork) return null;

  const { invoices, documents, openRequest, canRequestInvoice } = paperwork;
  const hasInvoice = invoices.some((invoice) => invoice.kind === "invoice");
  const offerInvoiceRequest = !openRequest && canRequestInvoice && !hasInvoice;
  // Only the request form needs them, to address an invoice elsewhere. Without
  // them the form still works, for the order's own billing address.
  const countries = offerInvoiceRequest
    ? await withFallback(async () => (await getCountries()).data, [])
    : [];
  const fileUrl = (kind: "invoices" | "documents", id: string) =>
    `/api/orders/${orderId}/files/${kind}/${id}${companyId ? `?company=${companyId}` : ""}`;

  const files = [
    ...invoices.map((invoice) => ({
      id: invoice.id,
      name: `${
        t.has(`invoiceKinds.${invoice.kind}`)
          ? t(`invoiceKinds.${invoice.kind}`)
          : invoice.kind
      } ${invoice.number}`,
      detail: `${formatDate(invoice.issued_on, "-", locale, "UTC")} · ${formatMoney(
        invoice.total,
        invoice.currency,
        locale,
      )}`,
      href: invoice.download_url ? fileUrl("invoices", invoice.id) : null,
    })),
    ...documents.map((document) => ({
      id: document.id,
      name: document.label,
      detail: document.uploaded_by_customer ? t("documentAddedByYou") : null,
      href: document.download_url ? fileUrl("documents", document.id) : null,
    })),
  ];

  return (
    <AccountSurface>
      <AccountSectionHeader
        title={
          orderNumber
            ? t("documentsFor", { number: orderNumber })
            : t("documents")
        }
        description={companyId ? undefined : t("documentsDescription")}
      />

      <div className="mt-6 flex flex-col gap-4">
        {files.length === 0 ? (
          <p className="border border-dashed border-border px-4 py-6 text-center text-body font-light text-muted-foreground">
            {t("noDocuments")}
          </p>
        ) : (
          <ul className="divide-y divide-border border border-border">
            {files.map((file) => (
              <li key={file.id} className="flex items-center gap-4 px-4 py-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center border border-border text-muted-foreground">
                  <FileText className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-body font-light text-foreground">
                    {file.name}
                  </p>
                  {file.detail && (
                    <p className="text-body font-light text-muted-foreground">
                      {file.detail}
                    </p>
                  )}
                </div>
                {file.href ? (
                  <Button asChild variant="secondary" size="sm">
                    <a
                      href={file.href}
                      aria-label={t("downloadFile", { name: file.name })}
                    >
                      <Download aria-hidden className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{t("download")}</span>
                    </a>
                  </Button>
                ) : (
                  <AccountPill>{t("fileNotReady")}</AccountPill>
                )}
              </li>
            ))}
          </ul>
        )}

        {openRequest && (
          <AccountMessage role="status">
            <Clock aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-normal text-foreground">
                {t("invoiceRequestedTitle")}
              </p>
              <p className="mt-2">{t("invoiceRequested")}</p>
            </div>
          </AccountMessage>
        )}

        <div className="flex flex-wrap gap-2 empty:hidden">
          {offerInvoiceRequest && (
            <InvoiceRequestForm
              orderId={orderId}
              companyName={companyName}
              billingAddress={billingAddress}
              countries={countries}
            />
          )}
          {forCompany && !companyId && <DocumentUploadForm orderId={orderId} />}
        </div>
      </div>
    </AccountSurface>
  );
}
