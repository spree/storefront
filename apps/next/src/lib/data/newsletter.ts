"use server";

import { getBuyerIpOptions, getClient, getLiveAccessToken } from "@/lib/spree";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type NewsletterSubscribeResult =
  | { success: true }
  | { success: false; error: "invalid_email" | "failed" };

/**
 * Subscribe an email address to the store's newsletter. A signed-in
 * customer's own address is linked to them and verified at once; any other
 * address is stored unverified until the store's confirmation flow runs.
 */
export async function subscribeToNewsletter(
  email: string,
): Promise<NewsletterSubscribeResult> {
  const address = email.trim();
  if (!EMAIL_PATTERN.test(address)) {
    return { success: false, error: "invalid_email" };
  }

  try {
    const [token, buyerIpOptions] = await Promise.all([
      getLiveAccessToken(),
      getBuyerIpOptions(),
    ]);
    await getClient().newsletterSubscribers.create(
      { email: address },
      { ...buyerIpOptions, ...(token ? { token } : {}) },
    );
    // Nothing about the subscriber goes back: whether an address is already
    // confirmed is someone else's business, and this form is public.
    return { success: true };
  } catch (error) {
    console.error("Newsletter signup failed", error);
    return { success: false, error: "failed" };
  }
}
