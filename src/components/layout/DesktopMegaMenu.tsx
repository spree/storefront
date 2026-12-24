"use client";

import Link from "next/link";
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
import { ProductImage } from "@/components/ui/product-image";
import { cn } from "@/lib/utils";

const MENU_CLOSE_DELAY_MS = 140;
/** Pictures shown beside the links of an open panel. */
const PANEL_IMAGE_LIMIT = 4;

export interface DesktopMenuItem {
  id: string;
  name: string;
  href: string;
  image_url: string | null;
}

export interface DesktopMenuLink {
  key: string;
  href: string;
  label: string;
  /** Pages listed in the link's panel. Without any, it is a plain link. */
  items?: DesktopMenuItem[];
}

interface DesktopMegaMenuProps {
  categories: NavCategory[];
  /** Links after the categories: collections, sellers, … */
  links: DesktopMenuLink[];
  basePath: string;
}

function categoryHref(basePath: string, category: NavCategory): string {
  return `${basePath}/c/${category.permalink}`;
}

interface MenuPanel {
  id: string;
  name: string;
  href: string;
  allLabel: string;
  items: DesktopMenuItem[];
  images: DesktopMenuItem[];
}

/** The pictures of a panel: its own pages first, else the section's picture. */
function panelImages(
  items: DesktopMenuItem[],
  fallback?: DesktopMenuItem,
): DesktopMenuItem[] {
  const withImage = items.filter((item) => item.image_url);
  if (withImage.length > 0) return withImage.slice(0, PANEL_IMAGE_LIMIT);
  return fallback?.image_url ? [fallback] : [];
}

function isWithin(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * The top-level categories and other sections inline from `xl`. Hovering or
 * focusing one with pages under it opens a full-width panel below the header
 * listing them, with up to four of their pictures.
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

  const activePanel = ((): MenuPanel | null => {
    const category = categories.find(({ id }) => id === activeId);
    if (category) {
      const href = categoryHref(basePath, category);
      const items = category.children.map((child) => ({
        id: child.id,
        name: child.name,
        href: categoryHref(basePath, child),
        image_url: child.image_url,
      }));
      return {
        id: category.id,
        name: category.name,
        href,
        allLabel: t("allInCategory", { category: category.name }),
        items,
        images: panelImages(items, {
          id: category.id,
          name: t("shopCategory", { category: category.name }),
          href,
          image_url: category.image_url,
        }),
      };
    }
    const link = links.find(({ key }) => key === activeId);
    if (!link?.items?.length) return null;
    return {
      id: link.key,
      name: link.label,
      href: link.href,
      allLabel: t("allInCategory", { category: link.label }),
      items: link.items,
      images: panelImages(link.items),
    };
  })();
  const activePanelId = activePanel
    ? `desktop-mega-menu-panel-${activePanel.id}`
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
            <Link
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
            </Link>
          );
        })}
        {links.map((link) => {
          const hasPanel = Boolean(link.items?.length);
          const isOpen = activeId === link.key;

          return (
            <Link
              key={link.key}
              href={link.href}
              ref={(node) => {
                if (node) triggerRefs.current.set(link.key, node);
                else triggerRefs.current.delete(link.key);
              }}
              aria-controls={hasPanel && isOpen ? activePanelId : undefined}
              aria-expanded={hasPanel ? isOpen : undefined}
              aria-haspopup={hasPanel ? "true" : undefined}
              data-underline-active={
                isOpen || isWithin(pathname, link.href) ? "true" : undefined
              }
              onClick={closeMenu}
              onFocus={() => handleItemEnter(link.key, hasPanel)}
              onPointerEnter={() => handleItemEnter(link.key, hasPanel)}
              className={cn(headerLinkClass, "text-foreground")}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>

      {activePanel &&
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
              aria-label={activePanel.name}
              className="fixed inset-x-0 top-27 z-50 max-h-[calc(100dvh-6.75rem)] overflow-y-auto overscroll-contain border-b border-border bg-background"
              onPointerEnter={cancelScheduledClose}
              onPointerLeave={scheduleClose}
            >
              <div className="grid w-full grid-cols-[minmax(12rem,1fr)_4fr] items-start gap-x-12 px-8 py-12">
                <div className="min-w-0">
                  <p className="text-[0.8125rem] font-normal text-muted-foreground uppercase">
                    {activePanel.name}
                  </p>
                  <nav aria-label={activePanel.name} className="mt-6 space-y-3">
                    <Link
                      href={activePanel.href}
                      onClick={closeMenu}
                      data-underline-active={
                        pathname === activePanel.href ? "true" : undefined
                      }
                      className={panelLinkClass}
                    >
                      {activePanel.allLabel}
                    </Link>
                    {activePanel.items.map((item) => (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={closeMenu}
                        data-underline-active={
                          isWithin(pathname, item.href) ? "true" : undefined
                        }
                        className={panelLinkClass}
                      >
                        {item.name}
                      </Link>
                    ))}
                  </nav>
                </div>

                {activePanel.images.length > 0 && (
                  <ul className="grid grid-cols-4 gap-x-5">
                    {activePanel.images.map((image) => (
                      <li key={image.id}>
                        <Link
                          href={image.href}
                          onClick={closeMenu}
                          className="group block text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                        >
                          <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden bg-muted">
                            <ProductImage
                              src={image.image_url}
                              alt=""
                              fill
                              sizes="20vw"
                              fallbackLabel={image.name}
                              className="object-cover object-center transition duration-500 group-hover:scale-[1.02] motion-reduce:transition-none"
                            />
                          </div>
                          <p className="pt-3 text-body font-light underline decoration-1 underline-offset-4">
                            {image.name}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </>,
          document.body,
        )}
    </div>
  );
}
