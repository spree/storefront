import { connection } from "next/server";
import { storeMcpResponse } from "@/lib/mcp/store-mcp";

/**
 * The store's MCP endpoint for shoppers' AI agents, on the storefront's own
 * domain, served by `@spree/mcp` over the Store API. It answers every
 * method but POST with 405.
 * To turn it off, delete this folder, `src/app/.well-known/ucp/` and the "AI
 * agents" section of `src/lib/llms-txt.ts`.
 */
async function handle(request: Request): Promise<Response> {
  // Keeps GET and HEAD from being prerendered at build time.
  await connection();
  return storeMcpResponse(request);
}

export {
  handle as DELETE,
  handle as GET,
  handle as HEAD,
  handle as OPTIONS,
  handle as PATCH,
  handle as POST,
  handle as PUT,
};
