import { SpreeError } from "@spree/sdk";
import { NextResponse } from "next/server";
import { withAuthRefresh } from "./auth-helpers";
import { getConfig } from "./config";

/** The shape of a record's id, so nothing else ends up in a request's path. */
const PREFIXED_ID = /^[A-Za-z0-9_]+$/;

export function isPrefixedId(value: string): boolean {
  return PREFIXED_ID.test(value);
}

/**
 * Streams a private file of the Store API to the signed-in customer. Spree
 * serves these only to whoever may read what they belong to, so the request is
 * made here with the customer's session rather than linked from the browser.
 *
 * @param path below `/api/v3/store`, built from checked ids only.
 */
export async function streamPrivateFile(path: string): Promise<NextResponse> {
  const { baseUrl, publishableKey } = getConfig();
  // Appended rather than resolved, so an API mounted under a path keeps it.
  const url = `${baseUrl.replace(/\/$/, "")}/api/v3/store${path}`;
  let upstream: Response;
  try {
    upstream = await withAuthRefresh(async ({ token, buyerIp }) => {
      const response = await fetch(url, {
        headers: {
          "X-Spree-Api-Key": publishableKey,
          Authorization: `Bearer ${token}`,
          // As the SDK sends it, so Spree limits each shopper on their own
          // address rather than the storefront server's.
          ...(buyerIp ? { "X-Spree-Buyer-Ip": buyerIp } : {}),
        },
        cache: "no-store",
      });
      // Thrown as the SDK does, which has the session renewed and this retried.
      if (response.status === 401) {
        throw new SpreeError(
          { error: { code: "unauthorized", message: "Not authenticated" } },
          401,
        );
      }
      return response;
    });
  } catch (error) {
    const status = error instanceof SpreeError ? error.status : 502;
    return new NextResponse(null, { status });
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
