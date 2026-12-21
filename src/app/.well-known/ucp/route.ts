import { connection } from "next/server";
import { ucpProfile } from "@/lib/mcp/agent-tools";

/**
 * The store's Universal Commerce Protocol profile, which tells an agent that
 * the store's MCP server is at `/mcp`. `404` when the store has no storefront
 * URL setting, or when the storefront's key is not a server-side key.
 */
export async function GET(): Promise<Response> {
  await connection();
  try {
    const profile = await ucpProfile();
    return profile
      ? Response.json(profile, {
          headers: { "Cache-Control": "public, max-age=300" },
        })
      : new Response(null, { status: 404 });
  } catch (error) {
    // The error names the API's address, so only its kind is logged.
    console.error(
      `UCP profile failed: ${error instanceof Error ? error.name : "unknown"}`,
    );
    return Response.json(
      { error: "The store could not be reached" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
