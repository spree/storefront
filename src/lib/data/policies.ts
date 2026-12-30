"use server";

import type { CountryCode, LocaleCode } from "@spree/sdk";
import { type Policy, SpreeError } from "@spree/sdk";
import { cacheLife, cacheTag } from "next/cache";
import { getSharedReadToken } from "@/lib/data/storefront-access";
import { getClient, getLocaleOptions } from "@/lib/spree";

export async function cachedGetPolicy(
  slugOrId: string,
  options: { locale?: LocaleCode; country?: CountryCode },
  userToken?: string,
): Promise<Policy | null> {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("policies", `policy:${slugOrId}`);
  try {
    return await getClient().policies.get(slugOrId, {
      ...options,
      ...(userToken ? { token: userToken } : undefined),
    });
  } catch (error) {
    if (error instanceof SpreeError && error.status === 404) return null;
    throw error;
  }
}

export async function getPolicy(
  slugOrId: string,
  options?: { locale?: LocaleCode; country?: CountryCode },
): Promise<Policy | null> {
  return cachedGetPolicy(
    slugOrId,
    options ?? (await getLocaleOptions()),
    await getSharedReadToken(),
  );
}

/** Every policy the store publishes, for link lists such as `/llms.txt`. */
export async function listPolicies(
  options: { locale?: LocaleCode; country?: CountryCode },
  userToken?: string,
): Promise<Policy[]> {
  "use cache: remote";
  cacheLife("tenMinutes");
  cacheTag("policies");
  return (
    await getClient().policies.list({
      ...options,
      ...(userToken ? { token: userToken } : undefined),
    })
  ).data;
}
