import type { LocaleCode, Policy } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { type RouteCountry, storeApiOptions } from "@/lib/codes";
import { listPolicies } from "@/lib/data/policies";
import {
  getSharedReadToken,
  isCatalogClosedToVisitor,
} from "@/lib/data/storefront-access";

/** What a footer needs to link to one of the store's policies. */
export type PolicyLink = Pick<Policy, "id" | "name" | "slug">;

const NO_POLICY_LINKS: PolicyLink[] = [];

/**
 * The policies the store publishes for this country and language, in the
 * Store API's order, for the storefront and checkout footers. They are
 * optional chrome like the footer's categories: the first load waits for a
 * real request instead of running while a page is prerendered, and a failed
 * request renders no policy links rather than failing the page. Successful
 * responses stay in `listPolicies`'s persistent cache; primitive arguments let
 * React share one load between the consumers of a request.
 */
export const getPolicyLinks = cache(
  async (country: RouteCountry, locale: LocaleCode): Promise<PolicyLink[]> => {
    await connection();

    try {
      // Spree would refuse them.
      if (await isCatalogClosedToVisitor()) return NO_POLICY_LINKS;
      const policies = await listPolicies(
        storeApiOptions({ country, locale }),
        await getSharedReadToken(),
      );
      // A link needs both a label and a path; skip anything missing either.
      return policies
        .filter((policy) => policy.slug && policy.name)
        .map(({ id, name, slug }) => ({ id, name, slug }));
    } catch (error) {
      unstable_rethrow(error);
      console.error("Failed to load policy links", error);
      return NO_POLICY_LINKS;
    }
  },
);
