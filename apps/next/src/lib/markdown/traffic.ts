import type { AgentDocumentVia } from "@spree/storefront/markdown";
import { headers } from "next/headers";
import {
  MARKDOWN_PATH_HEADER,
  MARKDOWN_VIA_HEADER,
} from "@/lib/markdown/negotiation";

export { logAgentRequest } from "@spree/storefront/markdown";

/**
 * The current request's headers, or null outside a request (in a unit test
 * that calls a route handler directly), where there is nothing to log.
 */
export async function currentRequestHeaders(): Promise<Headers | null> {
  try {
    return await headers();
  } catch {
    return null;
  }
}

/**
 * How the proxy says a Markdown request arrived; "direct" for a request
 * straight to a handler under `/api/markdown/`, which the proxy does not see.
 */
export function markdownViaOf(requestHeaders: Headers): AgentDocumentVia {
  const via = requestHeaders.get(MARKDOWN_VIA_HEADER);
  return via === "md-url" || via === "accept" ? via : "direct";
}

/** The path the agent asked for, as the proxy recorded it. */
export function markdownPathOf(requestHeaders: Headers): string | null {
  return requestHeaders.get(MARKDOWN_PATH_HEADER);
}
