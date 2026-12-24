"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { MobileMenuProps } from "@/components/layout/MobileMenuDrawer";
import { TriggerButton } from "@/components/ui/button";
import { iconButtonClass } from "@/components/ui/close-icon";
import { Menu, X } from "@/components/ui/icons";
import { useOverlayMounted } from "@/hooks/useLazyOverlay";
import { cn } from "@/lib/utils";

const loadDrawer = () => import("@/components/layout/MobileMenuDrawer");

/** Start downloading the drawer on intent, so it opens at once. */
const preloadDrawer = (): void => {
  void loadDrawer();
};

const MobileMenuDrawer = dynamic(
  () => loadDrawer().then((mod) => ({ default: mod.MobileMenuDrawer })),
  { loading: () => null },
);

/** The menu below `xl`: the header's menu button and the drawer it opens. */
export function MobileMenu(props: MobileMenuProps) {
  const t = useTranslations("header");
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPathname, setLastPathname] = useState(pathname);
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const mounted = useOverlayMounted(open);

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
        onClick={() => setOpen(true)}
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

      {mounted && (
        <MobileMenuDrawer
          {...props}
          trigger={trigger}
          open={open}
          onOpenChange={setOpen}
        />
      )}
    </>
  );
}
