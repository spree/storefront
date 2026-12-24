"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { MobileMenuProps } from "@/components/layout/MobileMenuDrawer";
import { TriggerButton } from "@/components/ui/button";
import { iconButtonClass } from "@/components/ui/close-icon";
import { Menu, X } from "@/components/ui/icons";
import { LazyOverlay, preloadOverlay } from "@/components/ui/lazy-overlay";
import { cn } from "@/lib/utils";

const loadDrawer = () => import("@/components/layout/MobileMenuDrawer");

/** Start downloading the drawer on intent, so it opens at once. */
const preloadDrawer = (): void => {
  preloadOverlay(loadDrawer);
};

const importOverlay = () => loadDrawer().then((mod) => mod.MobileMenuDrawer);

/** The menu below `xl`: the header's menu button and the drawer it opens. */
export function MobileMenu(props: MobileMenuProps) {
  const t = useTranslations("header");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);

  // A navigation closes the menu.
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  // The drawer is hidden from `xl`, so it closes when the window grows.
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const desktop = window.matchMedia("(min-width: 80rem)");
    const handleChange = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", handleChange);
    return () => desktop.removeEventListener("change", handleChange);
  }, []);

  return (
    <>
      <TriggerButton
        ref={setTrigger}
        aria-label={open ? t("closeMenu") : t("openMenu")}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(!open)}
        onPointerEnter={preloadDrawer}
        onFocus={preloadDrawer}
        className={cn(iconButtonClass, "z-[60] xl:hidden")}
      >
        {open ? (
          <X aria-hidden="true" className="size-6" />
        ) : (
          <Menu aria-hidden="true" className="size-6" />
        )}
      </TriggerButton>

      <LazyOverlay
        load={importOverlay}
        open={open}
        onCancel={() => setOpen(false)}
      >
        {(MobileMenuDrawer) => (
          <MobileMenuDrawer
            {...props}
            trigger={trigger}
            open={open}
            onOpenChange={setOpen}
          />
        )}
      </LazyOverlay>
    </>
  );
}
