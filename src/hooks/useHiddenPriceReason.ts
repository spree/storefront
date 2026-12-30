import type { PricingAccess } from "@spree/sdk";
import { usePathname } from "next/navigation";
import { useStore } from "@/contexts/StoreContext";
import {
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
 */
export function useHiddenPriceReason(
  access: PricingAccess | null | undefined,
): { reason: HiddenPriceReason; href: string | null } | null {
  const { companyRegistration } = useStore();
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const reason = hiddenPriceReason(access, { companyRegistration });

  switch (reason) {
    case null:
      return null;
    case "sign_in":
      return { reason, href: buildAccountLoginHref(basePath, pathname) };
    case "confirm_email":
      return { reason, href: `${basePath}${EMAIL_CONFIRMATION_PATH}` };
    case "register":
    case "approval":
      return { reason, href: `${basePath}/account/company` };
    default:
      return { reason, href: null };
  }
}
