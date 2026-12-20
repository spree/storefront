import { headers } from "next/headers";
import { classifyAgent } from "@/lib/markdown/agents";
import {
  MARKDOWN_PATH_HEADER,
  MARKDOWN_VIA_HEADER,
  type MarkdownVia,
} from "@/lib/markdown/negotiation";

/**
 * How an agent document was reached: a Markdown page through its `.md` URL
 * or `Accept` negotiation, `/llms.txt`, or "direct" for a request straight
 * to a handler under `/api/markdown/`, which the proxy does not see.
 */
export type AgentDocumentVia = MarkdownVia | "llms-txt" | "direct";

export interface AgentRequest {
  path: string | null;
  status: number;
  via: AgentDocumentVia;
  userAgent: string | null;
}

/**
 * One log line for an agent document request. It names the agent by its
 * family and published token only, and never holds the full User-Agent or
 * any address that could identify the person behind a user-triggered fetch.
 */
export function formatAgentRequestLog({
  path,
  status,
  via,
  userAgent,
}: AgentRequest): string {
  const agent = classifyAgent(userAgent);
  return `[agent-docs] ${JSON.stringify({
    path,
    status,
    via,
    agent: agent.family,
    bot: agent.bot,
    kind: agent.kind,
  })}`;
}

export function logAgentRequest(request: AgentRequest): void {
  console.info(formatAgentRequestLog(request));
}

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

/** How the proxy says a Markdown request arrived. */
export function markdownViaOf(requestHeaders: Headers): AgentDocumentVia {
  const via = requestHeaders.get(MARKDOWN_VIA_HEADER);
  return via === "md-url" || via === "accept" ? via : "direct";
}

/** The path the agent asked for, as the proxy recorded it. */
export function markdownPathOf(requestHeaders: Headers): string | null {
  return requestHeaders.get(MARKDOWN_PATH_HEADER);
}
