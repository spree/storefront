import { type Address, formatMoney } from "@spree/sdk";
import { Clock, Download, FileText } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  orderNumber,
  companyName,
  billingAddress,
  forCompany,
  locale,
}: {
  orderId: string;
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
  const paperwork = await getOrderPaperwork(orderId);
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
    `/api/orders/${orderId}/files/${kind}/${id}`;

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
    <Card className="mb-4 gap-4 shadow-none">
      <CardHeader>
        <CardTitle className="text-base font-semibold">
          {/* CardTitle is a div: the heading keeps the section in the outline. */}
          <h3>
            {orderNumber
              ? t("documentsFor", { number: orderNumber })
              : t("documents")}
          </h3>
        </CardTitle>
        <CardDescription>{t("documentsDescription")}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {files.length === 0 ? (
          <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            {t("noDocuments")}
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {files.map((file) => (
              <li key={file.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted">
                  <FileText
                    className="size-4 text-muted-foreground"
                    aria-hidden
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  {file.detail && (
                    <p className="text-xs text-muted-foreground">
                      {file.detail}
                    </p>
                  )}
                </div>
                {file.href ? (
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={file.href}
                      aria-label={t("downloadFile", { name: file.name })}
                    >
                      <Download aria-hidden />
                      <span className="hidden sm:inline">{t("download")}</span>
                    </a>
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    {t("fileNotReady")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}

        {openRequest && (
          <Alert role="status">
            <Clock aria-hidden />
            <AlertTitle>{t("invoiceRequestedTitle")}</AlertTitle>
            <AlertDescription>{t("invoiceRequested")}</AlertDescription>
          </Alert>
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
          {forCompany && <DocumentUploadForm orderId={orderId} />}
        </div>
      </CardContent>
    </Card>
  );
}
