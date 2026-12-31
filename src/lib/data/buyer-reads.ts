import { cacheLife } from "next/cache";
import { isBuyingRefusal } from "@/lib/companies";
import { type CatalogBuyer, getBuyingCompanyId } from "@/lib/spree";

export interface ReadForCompany {
  /** The company the answer is for; left out without one, or when refused. */
  forCompany?: string;
}

/**
 * Makes a catalog read inside a `"use cache"` function and sets how long it is
 * kept. When Spree refuses the company, the page shows what the customer gets
 * without one, and only for a moment: `lookUpCart` then drops the choice and
 * tells them. Handled in here because an error that leaves a cached function
 * no longer has its code.
 *
 * @returns the answer and the company it is for, so a page never mixes two
 */
export async function readForBuyer<T extends object>(
  buyer: CatalogBuyer | undefined,
  life: "catalog" | "tenMinutes",
  read: (buyer: Partial<CatalogBuyer>) => Promise<T>,
): Promise<T & ReadForCompany> {
  let answer: T;
  try {
    answer = await read(buyer ?? {});
  } catch (error) {
    if (!buyer?.company || !isBuyingRefusal(error)) throw error;
    answer = await read({ token: buyer.token });
    cacheLife("seconds");
    return answer;
  }
  // One call each: the generated types take a name, not a union of names.
  if (life === "catalog") cacheLife("catalog");
  else cacheLife("tenMinutes");
  return buyer?.company ? { ...answer, forCompany: buyer.company } : answer;
}

/** The same for a request that is not cached and signs itself in. */
export async function askForBuyingCompany<T>(
  ask: (options: { company?: string }) => Promise<T>,
): Promise<T> {
  const company = await getBuyingCompanyId();
  if (!company) return ask({});
  try {
    return await ask({ company });
  } catch (error) {
    if (!isBuyingRefusal(error)) throw error;
    return ask({});
  }
}
