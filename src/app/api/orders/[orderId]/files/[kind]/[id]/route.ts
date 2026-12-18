import { type NextRequest, NextResponse } from "next/server";
import { getAuthOptions, getConfig } from "@/lib/spree";

const KINDS = new Set(["invoices", "documents"]);
const PREFIXED_ID = /^[A-Za-z0-9_]+$/;

/**
 * Streams an invoice or order document to the signed-in customer. The Store
 * API serves these files only to whoever owns the order, so the request is
 * made here with the customer's session rather than linked from the browser.
 */
export async function GET(
  _request: NextRequest,
  {
    params,
  }: { params: Promise<{ orderId: string; kind: string; id: string }> },
) {
  const { orderId, kind, id } = await params;
  if (!KINDS.has(kind) || !PREFIXED_ID.test(orderId) || !PREFIXED_ID.test(id)) {
    return new NextResponse(null, { status: 404 });
  }

  const { token, buyerIp } = await getAuthOptions();
  if (!token) return new NextResponse(null, { status: 401 });

  const { baseUrl, publishableKey } = getConfig();
  // Appended rather than resolved, so an API mounted under a path keeps it.
  const url = `${baseUrl.replace(/\/$/, "")}/api/v3/store/orders/${orderId}/${kind}/${id}/download`;
  let upstream: Response;
  try {
    upstream = await fetch(url, {
      headers: {
        "X-Spree-Api-Key": publishableKey,
        Authorization: `Bearer ${token}`,
        // As the SDK sends it, so Spree limits each shopper on their own
        // address rather than the storefront server's.
        ...(buyerIp ? { "X-Spree-Buyer-Ip": buyerIp } : {}),
      },
      cache: "no-store",
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
  if (!upstream.ok || !upstream.body) {
    return new NextResponse(null, { status: upstream.status || 502 });
  }

  // Spree sends every file as an attachment. Keep it that way even if it
  // didn't, so a document a seller or buyer uploaded never renders on the
  // storefront's origin.
  const disposition = upstream.headers.get("Content-Disposition");
  return new NextResponse(upstream.body, {
    headers: {
      "Content-Type":
        upstream.headers.get("Content-Type") ?? "application/octet-stream",
      "Content-Disposition": disposition?.toLowerCase().startsWith("attachment")
        ? disposition
        : "attachment",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
      "Cache-Control": "private, no-store",
    },
  });
}
