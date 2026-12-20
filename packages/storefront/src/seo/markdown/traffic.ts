import { classifyAgent } from "./agents";
import type { MarkdownVia } from "./negotiation";

/**
 * How an agent document was reached: a Markdown page through its `.md` URL
 * or `Accept` negotiation, `/llms.txt`, or "direct" for a request straight
 * to a Markdown handler that skipped the storefront's routing.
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
