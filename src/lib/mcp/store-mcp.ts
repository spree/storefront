import { createStoreMcpHandler, serveUcpProfile } from "@spree/mcp/store";
import { type Client, createClient } from "@spree/sdk";
import { getConfig } from "@/lib/spree";
import { buyerIpFrom } from "@/lib/spree/buyer-ip";

let client: Client | null = null;
let handler: ((request: Request) => Promise<Response>) | null = null;

/**
 * The Store API client for shoppers' agents: the key a guest uses on the
 * public storefront (never the wholesale portal's), which must be a
 * server-side key. Retries are off because `@spree/mcp` sends a Store
 * API 429 straight back to the agent with its Retry-After.
 */
function agentClient(): Client | null {
  if (!client) {
    let config: ReturnType<typeof getConfig>;
    try {
      config = getConfig();
    } catch {
      // SPREE_API_URL or SPREE_PUBLISHABLE_KEY is not set.
      return null;
    }
    client = createClient({
      baseUrl: config.baseUrl,
      publishableKey: config.publishableKey,
      retry: false,
    });
  }
  return client;
}

function notConfigured(): Response {
  return Response.json(
    {
      error: {
        code: "not_found",
        message: "This storefront has no MCP server.",
      },
    },
    { status: 404 },
  );
}

/**
 * The store's MCP server for shoppers' AI agents (`@spree/mcp`), which
 * answers POST only. The
 * agent's address is read as a shopper's is (see `getBuyerIp`), and is its
 * rate limit key at the Store API.
 */
export async function storeMcpResponse(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  if (!handler) {
    const agent = agentClient();
    if (!agent) return notConfigured();
    handler = createStoreMcpHandler({
      client: agent,
      getCallerAddress: (request) => buyerIpFrom(request.headers),
    });
  }
  return handler(request);
}

/**
 * The answer for `/.well-known/ucp`: the store's UCP profile, 404 without a
 * storefront URL setting, a server-side key or the Store API settings, or the
 * Store API's 429.
 */
export async function ucpProfileResponse(): Promise<Response> {
  const agent = agentClient();
  return agent ? serveUcpProfile({ client: agent }) : notConfigured();
}
