import { isIP } from "node:net";
import { headers } from "next/headers";

/**
 * The shopper's IP address, for Spree to rate limit each shopper on their own.
 *
 * Every Store API call leaves from this server, so without it Spree counts all
 * shoppers as one visitor: five failed sign-ins from one person would lock
 * everyone out. Spree reads it only on a publishable key marked as server-side
 * (Settings → API keys) and ignores it otherwise.
 *
 * Read from `x-forwarded-for`, which the host's proxy sets. Vercel replaces the
 * header with the client's address; a proxy that appends to it puts the
 * address it saw last, which is why the last entry is taken. Without a proxy in
 * front, a shopper could choose their own address, so only deploy this behind
 * one. Anything that is not a single IP address is left out rather than sent,
 * since Spree refuses a malformed value with a 400.
 *
 * Reads request headers, so call it only where cookies are read too: in server
 * actions and request-time code, never inside a `"use cache"` function.
 */
export async function getBuyerIp(): Promise<string | undefined> {
  return buyerIpFrom(await headers());
}

/** The client's IP address from a request's headers, read as {@link getBuyerIp} reads it. */
export function buyerIpFrom(requestHeaders: Headers): string | undefined {
  const forwarded = requestHeaders.get("x-forwarded-for")?.split(",").pop();
  const address = (forwarded ?? requestHeaders.get("x-real-ip"))?.trim();

  return address && isIP(address) ? address : undefined;
}

/** Request options carrying the shopper's IP address, when there is one. */
export async function getBuyerIpOptions(): Promise<{ buyerIp?: string }> {
  const buyerIp = await getBuyerIp();
  return buyerIp ? { buyerIp } : {};
}
