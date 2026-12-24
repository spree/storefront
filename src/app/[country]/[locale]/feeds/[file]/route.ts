import { getConfig } from "@/lib/spree";
import { buyerIpFrom } from "@/lib/spree/buyer-ip";

/** A feed's slug as Spree writes it, with the extension of its format. */
const FEED_FILE = /^([a-z0-9_-]+)\.(?:xml|jsonl)$/;

/** What a shopping service sends to skip a file it already has. */
const REVALIDATION_HEADERS = ["if-none-match", "if-modified-since"];

const FILE_HEADERS = ["content-type", "etag", "last-modified"];

/**
 * A shopping service checks its copy on every fetch, and a CDN answers for
 * ten minutes, so repeated requests for a large file do not all reach Spree.
 */
const FILE_CACHE_CONTROL = "public, max-age=0, s-maxage=600, must-revalidate";

/**
 * How long Spree may take to start answering. Longer than other reads get:
 * Spree fetches the whole file from storage before it sends the first byte.
 */
const ANSWER_TIMEOUT_MS = 30_000;

/** Short, because a feed answers 404 until its first file is generated. */
const NOT_FOUND_CACHE_CONTROL = "public, max-age=60, s-maxage=60";

function notFound(): Response {
  return new Response(null, {
    status: 404,
    headers: { "Cache-Control": NOT_FOUND_CACHE_CONTROL },
  });
}

/** An error whose cause belongs in the server log, not in a public answer. */
function unavailable(reason: string, error?: unknown): Response {
  console.error(`Product feed: ${reason}`, ...(error ? [error] : []));
  return new Response(null, {
    status: 502,
    headers: { "Cache-Control": "no-store" },
  });
}

function refusalReason(status: number): string {
  switch (status) {
    case 401:
      return "the Store API answered 401. Check SPREE_PUBLISHABLE_KEY, and that the default sales channel shows prices to guests.";
    case 403:
      return "the Store API answered 403. SPREE_PUBLISHABLE_KEY must be a server-side key (Settings → API keys).";
    default:
      return `the Store API answered ${status}.`;
  }
}

/**
 * The Store API's answer. The time limit covers the wait for the answer, not
 * the download that follows: a large file may take longer than that to send.
 */
async function fetchFeedFile(
  request: Request,
  slug: string,
  market: { country: string; locale: string },
): Promise<Response> {
  const { baseUrl, publishableKey } = getConfig();
  const headers = new Headers({ "x-spree-api-key": publishableKey });
  for (const name of REVALIDATION_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const buyerIp = buyerIpFrom(request.headers);
  if (buyerIp) headers.set("x-spree-buyer-ip", buyerIp);

  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), ANSWER_TIMEOUT_MS);
  try {
    return await fetch(
      `${baseUrl.replace(/\/$/, "")}/api/v3/store/data_feeds/${slug}?${new URLSearchParams(market)}`,
      {
        method: request.method,
        headers,
        cache: "no-store",
        // Following one could send the key to another site.
        redirect: "error",
        signal: AbortSignal.any([request.signal, deadline.signal]),
      },
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A product feed file, such as `/us/en/feeds/google.xml` for Google Merchant
 * Center or `/us/en/feeds/openai.jsonl` for ChatGPT. Spree generates the files
 * (Settings → Product feeds) and gives them only to a server-side key, so
 * the storefront passes them on from its own domain. The Store API matches
 * the country and language exactly.
 */
export async function GET(
  request: Request,
  {
    params,
  }: { params: Promise<{ country: string; locale: string; file: string }> },
): Promise<Response> {
  const { country, locale, file } = await params;
  const slug = FEED_FILE.exec(file)?.[1];
  if (!slug) return notFound();

  let answer: Response;
  try {
    answer = await fetchFeedFile(request, slug, { country, locale });
  } catch (error) {
    // The client closed the connection, so nobody reads this answer.
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return unavailable(
      "the Store API could not be reached, or it redirected the request. SPREE_API_URL must be its final address.",
      error,
    );
  }

  if (!answer.ok && answer.status !== 304) {
    // Frees the connection, since the error's body is not passed on. This
    // fails when the connection broke meanwhile, and is then not needed.
    await answer.body?.cancel().catch(() => {});
    if (answer.status === 404) return notFound();
    if (answer.status === 429) {
      const retryAfter = answer.headers.get("retry-after");
      return new Response(null, {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          ...(retryAfter ? { "Retry-After": retryAfter } : {}),
        },
      });
    }
    return unavailable(refusalReason(answer.status));
  }

  const headers = new Headers({
    "Cache-Control": FILE_CACHE_CONTROL,
    // A browser that opens the file must not run script found in it.
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "sandbox",
  });
  for (const name of FILE_HEADERS) {
    const value = answer.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(answer.body, { status: answer.status, headers });
}
