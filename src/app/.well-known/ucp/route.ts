import { connection } from "next/server";
import { ucpProfileResponse } from "@/lib/mcp/agent-tools";

/**
 * The store's Universal Commerce Protocol profile, which tells an agent that
 * the store's MCP server is at `/mcp`. `404` when the store has no storefront
 * URL setting, or when the storefront's key is not a server-side key.
 */
export async function GET(): Promise<Response> {
  await connection();
  return ucpProfileResponse();
}
