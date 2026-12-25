"use client";

import type { Collection } from "@spree/sdk";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  isSaleCategory,
  type NavCategory,
} from "@/components/layout/navigation";
import { RegionPreferences } from "@/components/layout/RegionPreferences";
import { IntentLink } from "@/components/navigation/IntentLink";
import { iconButtonClass } from "@/components/ui/close-icon";
import { ArrowLeft, ChevronRight } from "@/components/ui/icons";
import { useOpenOnceMounted } from "@/hooks/useLazyOverlay";
import { cn } from "@/lib/utils";

type NavCollection = Pick<Collection, "id" | "name" | "permalink">;

type Panel =
  | { kind: "main" }
  | { kind: "category"; category: NavCategory }
  | { kind: "collections" };

export interface MobileMenuProps {
  rootCategories: NavCategory[];
  /** Collections listed in their own panel, like a category's children. */
  collections?: NavCollection[];
  basePath: string;
  /** Whether the wholesale addon is enabled — gates the trade portal link. */
  wholesaleEnabled: boolean;
  /** Whether marketplace seller pages are enabled — gates the sellers link. */
  marketplaceEnabled?: boolean;
}

interface MobileMenuDrawerProps extends MobileMenuProps {
  /** The menu button, which gets focus back. */
  trigger: HTMLElement | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const PANEL_TRANSITION_MS = 320;

const actionClass =
  "grid min-h-13 w-full grid-cols-[minmax(0,1fr)_1.5rem] items-center gap-4 py-1 text-left text-xl leading-tight font-light tracking-tight text-foreground transition-opacity hover:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const secondaryLinkClass =
  "flex min-h-11 items-center justify-between py-1 text-left text-body font-light text-foreground transition-opacity hover:opacity-65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const panelClass =
  "absolute inset-0 flex flex-col bg-popover transition-transform duration-300 ease-out motion-reduce:transition-none";

function ActionContent({
  children,
  hasChevron,
}: {
  children: ReactNode;
  hasChevron: boolean;
}) {
  return (
    <>
      <span>{children}</span>
      <span className="flex h-6 w-6 items-center justify-end justify-self-end text-foreground">
        {hasChevron && <ChevronRight aria-hidden="true" className="size-5" />}
      </span>
    </>
  );
}

/**
 * The drawer `MobileMenu` opens: from the right, under the header, with
 * panels that slide in for each level of categories.
 */
export function MobileMenuDrawer({
  trigger,
  open,
  onOpenChange,
  rootCategories,
  collections = [],
  basePath,
  wholesaleEnabled,
  marketplaceEnabled = false,
}: MobileMenuDrawerProps) {
  const t = useTranslations("header");
  const dialogOpen = useOpenOnceMounted(open);
  const [wasOpen, setWasOpen] = useState(open);
  const [panelStack, setPanelStack] = useState<Panel[]>([{ kind: "main" }]);
  // animatedIndex trails panelStack: a new panel mounts off-screen, then
  // slides in on the next frame.
  const [animatedIndex, setAnimatedIndex] = useState(0);
  const [isPopping, setIsPopping] = useState(false);
  const rafRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const cancelPendingCallbacks = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const handleOpenChange = (value: boolean) => {
    cancelPendingCallbacks();
    onOpenChange(value);
  };

  // Every session starts from the main panel, however the last one ended.
  if (wasOpen !== open) {
    setWasOpen(open);
    setPanelStack([{ kind: "main" }]);
    setAnimatedIndex(0);
    setIsPopping(false);
  }

  const close = () => handleOpenChange(false);

  const pushPanel = (panel: Panel) => {
    if (timeoutRef.current !== null) return;
    cancelPendingCallbacks();
    setIsPopping(false);
    flushSync(() => {
      setPanelStack((previous) => [...previous, panel]);
    });
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      setAnimatedIndex((previous) => previous + 1);
    });
  };

  const popPanel = () => {
    if (panelStack.length <= 1 || timeoutRef.current !== null) return;
    cancelPendingCallbacks();
    setIsPopping(true);
    setAnimatedIndex((previous) => Math.max(0, previous - 1));
    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = null;
      setPanelStack((previous) =>
        previous.length > 1 ? previous.slice(0, -1) : previous,
      );
      setIsPopping(false);
    }, PANEL_TRANSITION_MS);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: cleanup on unmount only
  useEffect(() => cancelPendingCallbacks, []);

  const categoryHref = (category: NavCategory) =>
    `${basePath}/c/${category.permalink}`;

  const renderCategory = (
    category: NavCategory,
    tone: "default" | "sale" = "default",
  ) => {
    const toneClass = tone === "sale" ? "text-destructive" : undefined;
    return category.children.length > 0 ? (
      <button
        key={category.id}
        type="button"
        onClick={() => pushPanel({ kind: "category", category })}
        className={cn(actionClass, toneClass)}
      >
        <ActionContent hasChevron>{category.name}</ActionContent>
      </button>
    ) : (
      <IntentLink
        key={category.id}
        href={categoryHref(category)}
        onClick={close}
        className={cn(actionClass, toneClass)}
      >
        <ActionContent hasChevron={false}>{category.name}</ActionContent>
      </IntentLink>
    );
  };

  const renderLink = (key: string, href: string, label: string) => (
    <IntentLink key={key} href={href} onClick={close} className={actionClass}>
      <ActionContent hasChevron={false}>{label}</ActionContent>
    </IntentLink>
  );

  const renderNestedPanel = (panel: Exclude<Panel, { kind: "main" }>) => {
    const title =
      panel.kind === "category" ? panel.category.name : t("collections");
    const allHref =
      panel.kind === "category"
        ? categoryHref(panel.category)
        : `${basePath}/collections`;

    return (
      <>
        <div className="relative flex min-h-16 items-center justify-center border-b border-border px-6 py-4">
          <button
            type="button"
            aria-label={t("back")}
            onClick={popPanel}
            className={cn(iconButtonClass, "absolute left-6")}
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
          </button>
          <p className="text-body font-light text-foreground">{title}</p>
        </div>

        <div className="flex-1 overflow-y-auto px-8 pt-8 pb-10">
          <h2 className="text-[0.8125rem] font-normal text-muted-foreground uppercase">
            {title}
          </h2>
          <nav aria-label={title} className="mt-4 space-y-0.5">
            {renderLink(
              "all",
              allHref,
              t("allInCategory", { category: title }),
            )}
            {panel.kind === "category"
              ? panel.category.children.map((child) => renderCategory(child))
              : collections.map((collection) =>
                  renderLink(
                    collection.id,
                    `${basePath}/collections/${collection.permalink}`,
                    collection.name,
                  ),
                )}
          </nav>
        </div>
      </>
    );
  };

  const isNestedPanel = panelStack.length > 1;
  const lastStackIndex = panelStack.length - 1;

  return (
    <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
      <DialogBackdrop className="fixed inset-x-0 top-25 bottom-0 z-40 bg-black/30 duration-300 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 motion-reduce:animate-none xl:hidden" />
      <DialogContent
        finalFocus={trigger ?? undefined}
        className="fixed top-25 right-0 bottom-0 z-50 flex w-[min(26.5rem,calc(100vw-2.25rem))] flex-col rounded-none border-t border-l border-border bg-popover text-popover-foreground outline-none duration-300 ease-out data-open:animate-in data-open:slide-in-from-right data-closed:animate-out data-closed:slide-out-to-right motion-reduce:animate-none xl:hidden"
      >
        <DialogTitle className="sr-only">{t("menu")}</DialogTitle>

        <div className="flex flex-1 flex-col overflow-hidden bg-popover">
          <div className="relative flex-1 overflow-hidden">
            {/* A panel at rest uses translate-none, not translate-x-0: any
                translate makes it a transformed ancestor of the region
                popover, and Chrome then opens the language <select>'s
                native picker away from the select. */}
            <div
              className={cn(
                panelClass,
                (animatedIndex === 0 && !isNestedPanel) ||
                  (isPopping && animatedIndex === 0)
                  ? "translate-none"
                  : "-translate-x-full",
              )}
            >
              <div className="flex flex-1 flex-col overflow-y-auto px-8 pt-5 pb-8">
                <nav aria-label={t("categories")} className="space-y-0.5">
                  {rootCategories.map((category) =>
                    renderCategory(
                      category,
                      isSaleCategory(category) ? "sale" : "default",
                    ),
                  )}
                  {collections.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => pushPanel({ kind: "collections" })}
                      className={actionClass}
                    >
                      <ActionContent hasChevron>
                        {t("collections")}
                      </ActionContent>
                    </button>
                  ) : (
                    renderLink(
                      "collections",
                      `${basePath}/collections`,
                      t("collections"),
                    )
                  )}
                  {marketplaceEnabled &&
                    renderLink("sellers", `${basePath}/sellers`, t("sellers"))}
                </nav>

                <div className="mt-8 space-y-0.5 pt-2">
                  <IntentLink
                    href={`${basePath}/products`}
                    onClick={close}
                    className={secondaryLinkClass}
                  >
                    {t("allProducts")}
                  </IntentLink>
                  {wholesaleEnabled && (
                    <Link
                      href={`${basePath}/wholesale`}
                      onClick={close}
                      className={secondaryLinkClass}
                    >
                      {t("wholesale")}
                    </Link>
                  )}
                  <Link
                    href={`${basePath}/account`}
                    onClick={close}
                    className={secondaryLinkClass}
                  >
                    {t("myAccount")}
                  </Link>
                  <Link
                    href={`${basePath}/account/wishlist`}
                    onClick={close}
                    className={secondaryLinkClass}
                  >
                    {t("wishlist")}
                  </Link>
                  <Link
                    href={`${basePath}/#contact`}
                    onClick={close}
                    className={secondaryLinkClass}
                  >
                    {t("contact")}
                  </Link>
                </div>
              </div>
              <div className="min-h-14">
                <RegionPreferences variant="menu" />
              </div>
            </div>

            {panelStack.map((panel, stackIndex) => {
              if (panel.kind === "main") return null;
              const isAnimatedIn = stackIndex <= animatedIndex;
              let translateClass = "translate-x-full";
              if (isAnimatedIn && stackIndex < lastStackIndex) {
                translateClass = "-translate-x-full";
              } else if (isAnimatedIn) {
                translateClass = "translate-none";
              }
              if (isPopping && stackIndex === animatedIndex) {
                translateClass = "translate-none";
              } else if (isPopping && stackIndex === lastStackIndex) {
                translateClass = "translate-x-full";
              }

              return (
                <div
                  key={`${panel.kind}-${panel.kind === "category" ? panel.category.id : "all"}-${stackIndex}`}
                  className={cn(panelClass, translateClass)}
                >
                  {renderNestedPanel(panel)}
                </div>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
