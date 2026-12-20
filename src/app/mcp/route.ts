import { connection } from "next/server";
import { forwardMcp, methodNotAllowed } from "@/lib/mcp/forward";

/**
 * The store's MCP endpoint for shoppers' AI agents, on the storefront's own
 * domain. Every call is forwarded to the Spree Store API (see `forwardMcp`).
 * To turn it off, delete this folder and the "AI agents" section of `src/lib/llms-txt.ts`.
 */
export function POST(request: Request): Promise<Response> {
  return forwardMcp(request);
}

// Exported so they answer with `Allow: POST`, which Next.js's own 405 leaves
// out. `connection()` keeps GET and HEAD from being prerendered at build time.
async function notAllowed(): Promise<Response> {
  await connection();
  return methodNotAllowed();
}

export {
  notAllowed as DELETE,
  notAllowed as GET,
  notAllowed as HEAD,
  notAllowed as OPTIONS,
  notAllowed as PATCH,
  notAllowed as PUT,
};
