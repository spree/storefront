import { type NextRequest, NextResponse } from "next/server";
import { isPrefixedId, streamPrivateFile } from "@/lib/spree";

const KINDS = new Set(["invoices", "documents"]);

/**
 * Streams an invoice or order document to the signed-in customer.
 * `?company=` reads an order a colleague placed for that company.
 */
export async function GET(
  request: NextRequest,
  {
    params,
  }: { params: Promise<{ orderId: string; kind: string; id: string }> },
) {
  const { orderId, kind, id } = await params;
  const companyId = request.nextUrl.searchParams.get("company");
  const ids = companyId === null ? [orderId, id] : [companyId, orderId, id];
  if (!KINDS.has(kind) || !ids.every(isPrefixedId)) {
    return new NextResponse(null, { status: 404 });
  }

  return streamPrivateFile(
    `${companyId ? `/companies/${companyId}` : ""}/orders/${orderId}/${kind}/${id}/download`,
  );
}
