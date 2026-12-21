import { createAgentToolsHandler, serveUcpProfile } from "@spree/agent-tools";
import { type Client, createClient } from "@spree/sdk";
import { getConfig } from "@/lib/spree";
import { buyerIpFrom } from "@/lib/spree/buyer-ip";

let client: Client | null = null;
let handler: ((request: Request) => Promise<Response>) | null = null;

/**
 * The Store API client for shoppers' agents: the key a guest uses on the
 * public storefront (never the wholesale portal's), which must be a
 * server-side key. Retries are off because `@spree/agent-tools` sends a Store
 * API 429 straight back to the agent with its Retry-After.
 */
function agentClient(): Client {
  if (!client) {
    const { baseUrl, publishableKey } = getConfig();
    client = createClient({ baseUrl, publishableKey, retry: false });
  }
  return client;
}

/**
 * The store's MCP server for shoppers' AI agents (`@spree/agent-tools`). The
 * agent's address is read as a shopper's is (see `getBuyerIp`), and is its
 * rate limit key at the Store API.
 */
export function agentToolsHandler(): (request: Request) => Promise<Response> {
  handler ??= createAgentToolsHandler({
    client: agentClient(),
    getCallerAddress: (request) => buyerIpFrom(request.headers),
  });
  return handler;
}

/**
 * The answer for `/.well-known/ucp`: the store's UCP profile, 404 without a
 * storefront URL setting or a server-side key, or the Store API's 429.
 */
export function ucpProfileResponse(): Promise<Response> {
  return serveUcpProfile({ client: agentClient() });
}
