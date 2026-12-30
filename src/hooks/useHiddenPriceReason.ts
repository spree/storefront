import type { PricingAccess } from "@spree/sdk";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useStore } from "@/contexts/StoreContext";
import {
  companyEntryPath,
  EMAIL_CONFIRMATION_PATH,
  type HiddenPriceReason,
  hiddenPriceReason,
} from "@/lib/companies";
import { buildAccountLoginHref } from "@/lib/utils/account-redirect";
import { extractBasePath } from "@/lib/utils/path";

/**
 * Why the store withholds prices from this shopper, and the page that can
 * change it; null when it withholds none. The company page serves both who has
 * no company yet and who has one that can't buy.
 *
 * `offerBusiness` is for a guest in a store that takes registrations: Spree
 * asks them to sign in whoever its prices are for, businesses included.
 */
export function useHiddenPriceReason(
  access: PricingAccess | null | undefined,
): {
  reason: HiddenPriceReason;
  href: string | null;
  guest: boolean;
  offerBusiness: boolean;
} | null {
  const { companyRegistration } = useStore();
  const { isAuthenticated, loading } = useAuth();
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const reason = hiddenPriceReason(access, { companyRegistration });

  if (!reason) return null;

  // Known only once the session has been read.
  const guest = !loading && !isAuthenticated;
  const hrefs: Partial<Record<HiddenPriceReason, string>> = {
    sign_in: buildAccountLoginHref(basePath, pathname),
    confirm_email: `${basePath}${EMAIL_CONFIRMATION_PATH}`,
    register: companyEntryPath(basePath, { guest }),
    approval: companyEntryPath(basePath, { guest: false }),
  };
  return {
    reason,
    href: hrefs[reason] ?? null,
    guest,
    offerBusiness: reason === "sign_in" && companyRegistration,
  };
}
