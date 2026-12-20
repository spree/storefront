import { getConfig } from "@/lib/spree";
import { getBuyerIp } from "@/lib/spree/buyer-ip";

/**
 * The largest request body the forward accepts: the Store API's own default
 * (`max_request_body_size`, 100 KB). A larger body would be refused by the API
 * anyway, so it is refused here before the storefront holds or sends it.
 */
export const MCP_MAX_BODY_BYTES = 102_400;

/**
 * How long one forwarded call may take, the API's answer body included. A
 * tool call runs a few Store API requests on the API's side; one that has not
 * answered by then is not going to, and should not hold this server.
 */
export const MCP_TIMEOUT_MS = 30_000;

/**
 * The agent's headers passed on unchanged. Everything else, `X-Spree-*` and
 * cookies included, is left behind: the outgoing headers are built from this
 * list, never copied from the request.
 */
const FORWARDED_REQUEST_HEADERS = [
  "content-type",
  "accept",
  "user-agent",
  "mcp-protocol-version",
  "authorization",
  "signature",
  "signature-input",
  "signature-agent",
  "content-digest",
  "ucp-agent",
  "idempotency-key",
] as const;

/** The API's headers passed back, with every `X-RateLimit-*` header. */
const RETURNED_RESPONSE_HEADERS = new Set([
  "content-type",
  "www-authenticate",
  "retry-after",
]);

function isReturnedHeader(name: string): boolean {
  return RETURNED_RESPONSE_HEADERS.has(name) || name.startsWith("x-ratelimit-");
}

/**
 * Whether the API refused the storefront's own key rather than the agent:
 * every 403, and a 401 that is not a sign-in challenge. The agent cannot fix
 * either, and a chat app reads a bare 401 as "sign in".
 */
function refusedStorefrontKey(response: Response): boolean {
  return (
    response.status === 403 ||
    (response.status === 401 && !response.headers.has("www-authenticate"))
  );
}

/** Statuses whose response may not carry a body (Fetch's "null body status"). */
const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304]);

const NO_STORE = { "Cache-Control": "no-store" };

function errorResponse(
  status: number,
  message: string,
  headers: Record<string, string> = {},
): Response {
  return Response.json(
    { error: message },
    { status, headers: { ...NO_STORE, ...headers } },
  );
}

/** Answer for every method but POST. */
export function methodNotAllowed(): Response {
  return errorResponse(405, "Method not allowed", { Allow: "POST" });
}

class BodyTooLargeError extends Error {}

function isTimeout(error: unknown): boolean {
  return error instanceof DOMException && error.name === "TimeoutError";
}

/**
 * The request body as the exact bytes the agent sent, so a signature over
 * them still verifies. Stops reading one byte past the limit, whatever
 * `Content-Length` claimed, and when `signal` aborts, so an agent that sends
 * its body slowly cannot hold this server past the time limit.
 */
async function readBody(
  request: Request,
  signal: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  const stated = Number(request.headers.get("content-length"));
  if (stated > MCP_MAX_BODY_BYTES) throw new BodyTooLargeError();
  if (!request.body) return new Uint8Array();

  const reader = request.body.getReader();
  // Cancelling ends a pending read as if the body were complete, so every
  // read checks the signal before its bytes are kept.
  const stop = () => reader.cancel().catch(() => {});
  signal.addEventListener("abort", stop, { once: true });
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > MCP_MAX_BODY_BYTES) {
        await reader.cancel();
        throw new BodyTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    signal.removeEventListener("abort", stop);
  }

  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function outgoingHeaders(request: Request): Promise<Headers> {
  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  // The key a guest on the default surface uses, never a gated surface's
  // (wholesale). That client sends no channel, so neither does the forward:
  // the API resolves it from the key, as for the storefront's own calls.
  headers.set("X-Spree-Api-Key", getConfig().publishableKey);
  const buyerIp = await getBuyerIp();
  if (buyerIp) headers.set("X-Spree-Buyer-IP", buyerIp);
  return headers;
}

/**
 * Forwards an agent's MCP call to the Store API's `POST /api/v3/store/mcp`
 * with the storefront's own key and the agent's address, and returns the
 * API's answer as it came, unless the API refused the storefront's key. It
 * reads no tool call and holds no protocol rule.
 */
export async function forwardMcp(request: Request): Promise<Response> {
  const signal = AbortSignal.any([
    request.signal,
    AbortSignal.timeout(MCP_TIMEOUT_MS),
  ]);

  let body: Uint8Array<ArrayBuffer>;
  try {
    body = await readBody(request, signal);
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return errorResponse(413, "Request body too large");
    }
    if (isTimeout(error)) {
      return errorResponse(504, "The request did not arrive in time");
    }
    return errorResponse(400, "Could not read the request body");
  }

  try {
    const response = await fetch(`${getConfig().baseUrl}/api/v3/store/mcp`, {
      method: "POST",
      headers: await outgoingHeaders(request),
      body: body.byteLength > 0 ? body : undefined,
      cache: "no-store",
      redirect: "manual",
      signal,
    });
    if (refusedStorefrontKey(response)) {
      await response.body?.cancel();
      console.error(
        `MCP forward: the Store API refused the storefront's key (${response.status})`,
      );
      return errorResponse(
        502,
        "The store's MCP server is not set up correctly",
      );
    }
    // Read inside the deadline, so an answer whose body stalls is cut off too.
    const responseBody = NULL_BODY_STATUSES.has(response.status)
      ? null
      : await response.arrayBuffer();

    const headers = new Headers(NO_STORE);
    response.headers.forEach((value, name) => {
      if (isReturnedHeader(name)) headers.set(name, value);
    });
    return new Response(
      responseBody && responseBody.byteLength > 0 ? responseBody : null,
      { status: response.status, headers },
    );
  } catch (error) {
    const timedOut = isTimeout(error);
    // The error names the API's address, so only its kind is logged.
    console.error(
      `MCP forward failed: ${error instanceof Error ? error.name : "unknown"}`,
    );
    return timedOut
      ? errorResponse(504, "The store did not answer in time")
      : errorResponse(502, "The store could not be reached");
  }
}
