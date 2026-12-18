"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { MainContent, SkipLink } from "@/components/layout/SkipLink";
import { StoreLogo } from "@/components/layout/StoreLogo";
import { ChevronDown } from "@/components/ui/icons";
import {
  CheckoutProvider,
  CheckoutSummary,
  useCheckout,
} from "@/contexts/CheckoutContext";
import { useStore } from "@/contexts/StoreContext";
import { POLICY_LINKS } from "@/lib/constants/policies";
import { cn } from "@/lib/utils";
import { extractBasePath } from "@/lib/utils/path";

function CheckoutHeader() {
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const t = useTranslations("checkoutLayout");
  const { storeName, storeLogoUrl } = useStore();

  return (
    <header className="border-b border-border bg-background">
      <div className="flex h-22 items-center justify-center px-6">
        {/* The logo is the way back to the store, so it carries that name. */}
        <Link
          href={basePath || "/"}
          aria-label={t("backToStore")}
          className="inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <StoreLogo name={storeName} logoUrl={storeLogoUrl} />
        </Link>
      </div>
    </header>
  );
}

function CheckoutFooter() {
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const t = useTranslations("checkoutLayout");
  const tp = useTranslations("policies");
  const { storeName } = useStore();

  return (
    <footer className="border-t border-border bg-background px-6 py-5">
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
        <p className="text-sm font-light text-muted-foreground">
          {t("allRightsReserved", {
            year: new Date().getFullYear(),
            storeName,
          })}
        </p>
        {POLICY_LINKS.map((policy) => (
          <span key={policy.slug}>
            <Link
              href={`${basePath}/policies/${policy.slug}`}
              target="_blank"
              className="text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {tp(policy.nameKey)}
            </Link>
          </span>
        ))}
      </div>
    </footer>
  );
}

function CheckoutSummaryAside() {
  const [isOpen, setIsOpen] = useState(false);
  const t = useTranslations("checkoutLayout");
  const { summaryTotal } = useCheckout();

  return (
    <aside className="border-b border-border bg-background text-foreground lg:sticky lg:top-0 lg:col-start-2 lg:row-start-1 lg:self-start lg:border-b-0">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-controls="checkout-summary-panel"
        className={cn(
          "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 bg-muted px-5 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 lg:hidden",
          isOpen && "border-b border-border",
        )}
      >
        <span className="inline-flex min-w-0 items-center gap-1.5 text-body font-light text-foreground">
          <span className="truncate">{t("orderSummary")}</span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none",
              isOpen && "rotate-180",
            )}
          />
        </span>
        {summaryTotal && (
          <span className="text-body font-normal text-foreground">
            {summaryTotal}
          </span>
        )}
      </button>

      <div
        id="checkout-summary-panel"
        className={cn(isOpen ? "block" : "hidden", "lg:block")}
      >
        <div className="px-6 pt-6 pb-6 lg:mr-auto lg:max-w-checkout lg:px-14 lg:py-12">
          <div className="lg:max-w-checkout">
            <CheckoutSummary />
          </div>
        </div>
      </div>
    </aside>
  );
}

interface CheckoutLayoutProps {
  children: React.ReactNode;
}

function CheckoutLayoutContent({ children }: CheckoutLayoutProps) {
  const { summaryContent } = useCheckout();
  const pathname = usePathname();
  // The order-placed page shows the order inline, so it gets the full width
  // instead of the two columns. That is known from the URL, so the page
  // renders full width from its first paint, rather than in two columns until
  // its effect clears the summary.
  const hasSummary =
    summaryContent !== null && !pathname.includes("/order-placed/");

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SkipLink />
      <CheckoutHeader />
      <MainContent className="min-h-[calc(100vh-9.75rem)] flex-1">
        {/* The page keeps one place in the tree whether or not the summary
            shows: moving it would remount the page, and order-placed reads
            its one-time completion cache on mount. */}
        <div
          className={cn(
            hasSummary &&
              "lg:grid lg:min-h-[calc(100vh-5.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start",
          )}
        >
          {hasSummary && <CheckoutSummaryAside />}
          <section
            className={cn(
              hasSummary &&
                "lg:col-start-1 lg:row-start-1 lg:min-h-[calc(100vh-5.5rem)] lg:border-r lg:border-border",
            )}
          >
            <div
              className={cn(
                hasSummary &&
                  "px-6 py-8 lg:ml-auto lg:flex lg:min-h-full lg:w-full lg:max-w-checkout lg:flex-col lg:px-14 lg:py-12",
              )}
            >
              {children}
            </div>
          </section>
        </div>
      </MainContent>
      <CheckoutFooter />
    </div>
  );
}

export default function CheckoutLayout({ children }: CheckoutLayoutProps) {
  return (
    <CheckoutProvider>
      <CheckoutLayoutContent>{children}</CheckoutLayoutContent>
    </CheckoutProvider>
  );
}
