"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  headerCountBadgeClass,
  headerDesktopActionClass,
  headerMobileActionClass,
} from "@/components/layout/link-styles";
import {
  ArrowLeft,
  LayoutGrid,
  ListPlus,
  LogOut,
  ShoppingBag,
  User,
} from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useStore } from "@/contexts/StoreContext";
import { cn } from "@/lib/utils";
import { wholesaleSignInHref } from "@/lib/wholesale";

interface WholesaleHeaderProps {
  basePath: string;
  /** Signed-in buyer's name. Omitted for a guest browsing a prices-hidden catalog. */
  customerName?: string;
  /**
   * Whether a customer is signed in. When false (a guest on a `prices_hidden`
   * channel) the header swaps the name + cart + sign-out for a single sign-in
   * link, since a guest has no wholesale cart and nothing to sign out of.
   */
  authenticated?: boolean;
  /** Sign-in destination for the guest affordance (includes `?redirect=`). */
  signInHref?: string;
}

/**
 * Portal chrome for the wholesale surface, built like the storefront header:
 * light sentence-case text links from `xl`, icon actions below it, and the store name as
 * the brand with a "Wholesale" label. For a signed-in buyer it shows the
 * wholesale cart, their name, and sign-out; for a guest browsing a
 * prices-hidden catalog it shows a sign-in link instead. The cart count comes
 * from the wholesale-bound <CartProvider> the gate wraps this in.
 */
export function WholesaleHeader({
  basePath,
  customerName,
  authenticated = true,
  signInHref,
}: WholesaleHeaderProps) {
  const t = useTranslations("wholesale");
  const th = useTranslations("header");
  const { itemCount } = useCart();
  const { logout } = useAuth();
  const { storeName } = useStore();
  const pathname = usePathname();

  const wholesaleBase = `${basePath}/wholesale`;
  const quickOrderHref = `${wholesaleBase}/quick-order`;
  const cartHref = `${wholesaleBase}/cart`;
  const guestSignInHref = signInHref ?? wholesaleSignInHref(basePath);

  const catalogActive =
    pathname === wholesaleBase ||
    pathname.startsWith(`${wholesaleBase}/products`);
  const quickOrderActive = pathname.startsWith(quickOrderHref);

  return (
    <header className="sticky top-0 z-30 bg-background">
      <div className="border-b border-border bg-background">
        <div className="relative flex h-16 w-full items-center gap-6 px-4 xl:grid xl:h-18 xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] xl:gap-8">
          <nav className="flex h-full min-w-0 items-center gap-6 xl:gap-8">
            <Link
              href={wholesaleBase}
              data-underline-active={catalogActive}
              aria-current={catalogActive ? "page" : undefined}
              className={headerDesktopActionClass}
            >
              {t("nav.catalog")}
            </Link>
            <Link
              href={wholesaleBase}
              aria-label={t("nav.catalog")}
              aria-current={catalogActive ? "page" : undefined}
              className={headerMobileActionClass}
            >
              <LayoutGrid aria-hidden="true" className="size-6" />
            </Link>
            {/* Quick Order is an ordering surface — hidden from guests, who are
                walled off it and have no wholesale cart. */}
            {authenticated && (
              <>
                <Link
                  href={quickOrderHref}
                  data-underline-active={quickOrderActive}
                  aria-current={quickOrderActive ? "page" : undefined}
                  className={headerDesktopActionClass}
                >
                  {t("nav.quickOrder")}
                </Link>
                <Link
                  href={quickOrderHref}
                  aria-label={t("nav.quickOrder")}
                  aria-current={quickOrderActive ? "page" : undefined}
                  className={headerMobileActionClass}
                >
                  <ListPlus aria-hidden="true" className="size-6" />
                </Link>
              </>
            )}
          </nav>

          <Link
            href={wholesaleBase}
            className="absolute left-1/2 flex max-w-[40%] -translate-x-1/2 flex-col items-center gap-1 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 xl:static xl:max-w-none xl:translate-x-0 xl:justify-self-center"
          >
            <span className="max-w-full truncate text-xl leading-none font-normal uppercase tracking-tight text-foreground">
              {storeName || t("portalName")}
            </span>
            <span className="text-sm leading-none font-light text-muted-foreground">
              {t("badge")}
            </span>
          </Link>

          <div className="ml-auto flex min-w-0 items-center justify-end gap-6 xl:ml-0 xl:gap-0 xl:justify-self-end">
            {authenticated && customerName && (
              <span className="hidden max-w-48 truncate text-body font-light text-muted-foreground xl:inline">
                {customerName}
              </span>
            )}

            <Link
              href={basePath}
              className={cn(headerDesktopActionClass, "ml-5")}
            >
              {t("nav.backToStore")}
            </Link>
            <Link
              href={basePath}
              aria-label={t("nav.backToStore")}
              className={headerMobileActionClass}
            >
              <ArrowLeft aria-hidden="true" className="size-6" />
            </Link>

            {authenticated ? (
              <>
                <Link
                  href={cartHref}
                  aria-label={t("nav.cart")}
                  className={cn(headerDesktopActionClass, "ml-5")}
                >
                  {itemCount > 0
                    ? th("cartWithCount", { count: itemCount })
                    : th("cart")}
                </Link>
                <Link
                  href={cartHref}
                  aria-label={t("nav.cart")}
                  className={headerMobileActionClass}
                >
                  <ShoppingBag aria-hidden="true" className="size-6" />
                  {itemCount > 0 && (
                    <span aria-hidden="true" className={headerCountBadgeClass}>
                      {itemCount}
                    </span>
                  )}
                </Link>

                <button
                  type="button"
                  onClick={() => logout()}
                  className={cn(headerDesktopActionClass, "ml-5")}
                >
                  {t("nav.signOut")}
                </button>
                <button
                  type="button"
                  onClick={() => logout()}
                  aria-label={t("nav.signOut")}
                  className={headerMobileActionClass}
                >
                  <LogOut aria-hidden="true" className="size-6" />
                </button>
              </>
            ) : (
              <>
                <Link
                  href={guestSignInHref}
                  className={cn(headerDesktopActionClass, "ml-5")}
                >
                  {t("nav.signIn")}
                </Link>
                <Link
                  href={guestSignInHref}
                  aria-label={t("nav.signIn")}
                  className={headerMobileActionClass}
                >
                  <User aria-hidden="true" className="size-6" />
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
