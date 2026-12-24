"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  headerLinkClass,
  panelLinkClass,
} from "@/components/layout/link-styles";
import {
  isSaleCategory,
  type NavCategory,
} from "@/components/layout/navigation";
import { IntentLink } from "@/components/navigation/IntentLink";
import { ProductImage } from "@/components/ui/product-image";
import { cn } from "@/lib/utils";

const MENU_CLOSE_DELAY_MS = 140;

export interface DesktopMenuLink {
  key: string;
  href: string;
  label: string;
}

interface DesktopMegaMenuProps {
  categories: NavCategory[];
  /** Links after the categories, with no panel: collections, sellers, … */
  links: DesktopMenuLink[];
  basePath: string;
}

function categoryHref(basePath: string, category: NavCategory): string {
  return `${basePath}/c/${category.permalink}`;
}

function isWithin(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The top-level categories inline from `xl`. Hovering or focusing one with
 * subcategories opens a full-width panel under the header listing them.
 */
export function DesktopMegaMenu({
  categories,
  links,
  basePath,
}: DesktopMegaMenuProps) {
  const t = useTranslations("header");
  const pathname = usePathname();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [lastPathname, setLastPathname] = useState(pathname);
  const closeTimeoutRef = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRefs = useRef(new Map<string, HTMLAnchorElement>());
  const suppressFocusOpenRef = useRef(false);

  // A navigation closes the panel.
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setActiveId(null);
  }

  const activeCategory =
    categories.find((category) => category.id === activeId) ?? null;
  const activePanelId = activeCategory
    ? `desktop-mega-menu-panel-${activeCategory.id}`
    : undefined;
  const currentCategoryId =
    categories.find((category) =>
      isWithin(pathname, categoryHref(basePath, category)),
    )?.id ?? null;

  const closeMenu = () => setActiveId(null);

  const cancelScheduledClose = () => {
    if (closeTimeoutRef.current !== null) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const scheduleClose = () => {
    cancelScheduledClose();
    closeTimeoutRef.current = window.setTimeout(() => {
      closeTimeoutRef.current = null;
      setActiveId(null);
    }, MENU_CLOSE_DELAY_MS);
  };

  const handleItemEnter = (id: string, hasPanel: boolean) => {
    if (suppressFocusOpenRef.current) return;
    cancelScheduledClose();
    setActiveId(hasPanel ? id : null);
  };

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current !== null) {
        window.clearTimeout(closeTimeoutRef.current);
      }
    };
  }, []);

  // Below `xl` the inline menu is hidden, so its panel goes too.
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const desktop = window.matchMedia("(min-width: 80rem)");
    const handleChange = () => {
      if (!desktop.matches) setActiveId(null);
    };
    desktop.addEventListener("change", handleChange);
    return () => desktop.removeEventListener("change", handleChange);
  }, []);

  // Escape returns focus to the trigger, ArrowDown moves into the panel, and
  // a pointer or focus outside the menu closes it.
  useEffect(() => {
    if (!activeId) return;
    const openId = activeId;
    const isInsideMenu = (target: EventTarget | null) =>
      target instanceof Node &&
      Boolean(
        rootRef.current?.contains(target) || panelRef.current?.contains(target),
      );

    const handleKeyDown = (event: KeyboardEvent) => {
      const trigger = triggerRefs.current.get(openId);
      if (event.key === "ArrowDown" && document.activeElement === trigger) {
        const firstLink =
          panelRef.current?.querySelector<HTMLAnchorElement>("a[href]");
        if (firstLink) {
          event.preventDefault();
          firstLink.focus();
        }
        return;
      }
      if (event.key !== "Escape") return;
      suppressFocusOpenRef.current = true;
      setActiveId(null);
      trigger?.focus();
      window.setTimeout(() => {
        suppressFocusOpenRef.current = false;
      }, 0);
    };
    const handleOutside = (event: Event) => {
      if (!isInsideMenu(event.target)) setActiveId(null);
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("focusin", handleOutside);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("focusin", handleOutside);
    };
  }, [activeId]);

  if (categories.length === 0 && links.length === 0) return null;

  return (
    <div className="hidden h-full min-w-0 xl:block" ref={rootRef}>
      <nav
        aria-label={t("mainNavigation")}
        className="flex h-full min-w-0 items-stretch gap-5 2xl:gap-6"
        onPointerEnter={cancelScheduledClose}
        onPointerLeave={scheduleClose}
      >
        {categories.map((category) => {
          const hasChildren = category.children.length > 0;
          const isOpen = activeId === category.id;

          return (
            <IntentLink
              key={category.id}
              href={categoryHref(basePath, category)}
              ref={(node) => {
                if (node) triggerRefs.current.set(category.id, node);
                else triggerRefs.current.delete(category.id);
              }}
              aria-controls={hasChildren && isOpen ? activePanelId : undefined}
              aria-expanded={hasChildren ? isOpen : undefined}
              aria-haspopup={hasChildren ? "true" : undefined}
              data-underline-active={
                isOpen || currentCategoryId === category.id ? "true" : undefined
              }
              onClick={closeMenu}
              onFocus={() => handleItemEnter(category.id, hasChildren)}
              onPointerEnter={() => handleItemEnter(category.id, hasChildren)}
              className={cn(
                headerLinkClass,
                isSaleCategory(category)
                  ? "text-destructive"
                  : "text-foreground",
              )}
            >
              {category.name}
            </IntentLink>
          );
        })}
        {links.map((link) => (
          <IntentLink
            key={link.key}
            href={link.href}
            data-underline-active={
              isWithin(pathname, link.href) ? "true" : undefined
            }
            onFocus={() => handleItemEnter(link.key, false)}
            onPointerEnter={() => handleItemEnter(link.key, false)}
            className={cn(headerLinkClass, "text-foreground")}
          >
            {link.label}
          </IntentLink>
        ))}
      </nav>

      {activeCategory &&
        activePanelId &&
        createPortal(
          <>
            <button
              type="button"
              aria-label={t("closeMenu")}
              className="fixed inset-x-0 top-27 bottom-0 z-40 cursor-default bg-black/30"
              onClick={closeMenu}
            />
            <section
              ref={panelRef}
              id={activePanelId}
              aria-label={activeCategory.name}
              className="fixed inset-x-0 top-27 z-50 max-h-[calc(100dvh-6.75rem)] overflow-y-auto overscroll-contain border-b border-border bg-background"
              onPointerEnter={cancelScheduledClose}
              onPointerLeave={scheduleClose}
            >
              <div className="flex w-full px-8 py-12">
                <div
                  className={
                    activeCategory.image_url
                      ? "grid grid-cols-[minmax(14rem,19rem)_17rem] items-start gap-x-24"
                      : "grid grid-cols-[minmax(14rem,19rem)] items-start"
                  }
                >
                  <div className="min-w-0">
                    <p className="text-[0.8125rem] font-normal text-muted-foreground uppercase">
                      {activeCategory.name}
                    </p>
                    <nav
                      aria-label={activeCategory.name}
                      className="mt-6 space-y-3"
                    >
                      <IntentLink
                        href={categoryHref(basePath, activeCategory)}
                        onClick={closeMenu}
                        data-underline-active={
                          pathname === categoryHref(basePath, activeCategory)
                            ? "true"
                            : undefined
                        }
                        className={panelLinkClass}
                      >
                        {t("allInCategory", { category: activeCategory.name })}
                      </IntentLink>
                      {activeCategory.children.map((child) => (
                        <IntentLink
                          key={child.id}
                          href={categoryHref(basePath, child)}
                          onClick={closeMenu}
                          data-underline-active={
                            isWithin(pathname, categoryHref(basePath, child))
                              ? "true"
                              : undefined
                          }
                          className={panelLinkClass}
                        >
                          {child.name}
                        </IntentLink>
                      ))}
                    </nav>
                  </div>

                  {activeCategory.image_url && (
                    <IntentLink
                      href={categoryHref(basePath, activeCategory)}
                      onClick={closeMenu}
                      className="group block max-w-[17rem] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      <div className="relative flex aspect-square w-full max-w-[17rem] items-center justify-center overflow-hidden bg-muted">
                        <ProductImage
                          src={activeCategory.image_url}
                          alt={activeCategory.name}
                          fill
                          sizes="17rem"
                          fallbackLabel={activeCategory.name}
                          className="object-cover object-center transition duration-500 group-hover:scale-[1.02] motion-reduce:transition-none"
                        />
                      </div>
                      <p className="pt-3 text-body font-light underline decoration-1 underline-offset-4">
                        {t("shopCategory", { category: activeCategory.name })}
                      </p>
                    </IntentLink>
                  )}
                </div>
              </div>
            </section>
          </>,
          document.body,
        )}
    </div>
  );
}
