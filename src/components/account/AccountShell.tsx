"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChevronRight, LogOut } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import type { CompanyEntry } from "@/lib/data/companies";
import { QUICK_ORDER_PATH } from "@/lib/quick-order";
import { cn } from "@/lib/utils";
import { extractBasePath } from "@/lib/utils/path";
import { AccountPageHeader, accountShellClassName } from "./AccountUi";
import { WhenCompanyEntry } from "./WhenCompanyEntry";

function getNavItems(t: ReturnType<typeof useTranslations<"account">>): {
  href: string;
  label: string;
}[] {
  return [
    { href: "/account", label: t("overview") },
    { href: "/account/orders", label: t("orders") },
    { href: "/account/wishlist", label: t("wishlist") },
    { href: "/account/addresses", label: t("addresses") },
    { href: "/account/credit-cards", label: t("paymentMethods") },
    { href: "/account/gift-cards", label: t("giftCards") },
    { href: "/account/profile", label: t("profile") },
  ];
}

interface AccountShellProps {
  children: React.ReactNode;
  /** What to show about companies, still being asked. */
  companyEntry: Promise<CompanyEntry>;
}

export function AccountShell({ children, companyEntry }: AccountShellProps) {
  const t = useTranslations("account");
  const tq = useTranslations("quickOrder");
  const pathname = usePathname();
  const router = useRouter();
  const basePath = extractBasePath(pathname);
  const { user, logout } = useAuth();
  const navItems = getNavItems(t);
  const [signingOut, setSigningOut] = useState(false);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      router.replace(`${basePath}/account`);
    } finally {
      setSigningOut(false);
    }
  };

  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name || ""}`.trim()
    : t("myAccount");

  return (
    <section className={accountShellClassName}>
      <AccountPageHeader
        label={t("myAccount")}
        title={displayName}
        description={user?.email}
        action={
          <Button
            type="button"
            variant="secondary"
            disabled={signingOut}
            onClick={handleLogout}
          >
            <LogOut aria-hidden="true" className="h-4 w-4" />
            {signingOut ? t("signingOut") : t("signOut")}
          </Button>
        }
      />

      <div className="grid gap-10 lg:grid-cols-4 lg:gap-14">
        <aside className="h-fit">
          <nav aria-label={t("myAccount")} className="border-t border-border">
            {navItems.map((item) => (
              <NavLink key={item.href} {...item} />
            ))}
            <Suspense fallback={null}>
              <WhenCompanyEntry companyEntry={companyEntry} is="member">
                <NavLink href="/account/company" label={t("company")} />
              </WhenCompanyEntry>
              <WhenCompanyEntry companyEntry={companyEntry} is="buyer">
                <NavLink href={QUICK_ORDER_PATH} label={tq("title")} />
              </WhenCompanyEntry>
            </Suspense>
          </nav>
        </aside>

        <div className="min-w-0 lg:col-span-3">{children}</div>
      </div>
    </section>
  );
}

function NavLink({ href: path, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const href = `${extractBasePath(pathname)}${path}`;
  const isActive =
    pathname === href || (path !== "/account" && pathname.startsWith(href));

  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex items-center justify-between border-b border-border py-4 text-body font-light transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
        isActive
          ? "text-foreground"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {label}
      <ChevronRight aria-hidden="true" className="size-4" />
    </Link>
  );
}
