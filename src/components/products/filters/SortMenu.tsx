"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import type {
  SortMenuFocus,
  SortMenuListProps,
} from "@/components/products/filters/SortMenuList";
import { TriggerButton } from "@/components/ui/button";
import { ChevronDown } from "@/components/ui/icons";
import { LazyOverlay, preloadOverlay } from "@/components/ui/lazy-overlay";
import { cn } from "@/lib/utils";
import { getSortOptionLabel } from "@/lib/utils/filters";
import { getFilterButtonClassName } from "./filter-ui";

const loadSortMenuList = () =>
  import("@/components/products/filters/SortMenuList");

/** Start downloading the menu on intent, so it opens at once. */
const preloadSortMenuList = (): void => {
  preloadOverlay(loadSortMenuList);
};

const importOverlay = () => loadSortMenuList().then((mod) => mod.SortMenuList);

interface SortMenuProps extends SortMenuListProps {
  className?: string;
}

/**
 * The listing's sort control: an outlined trigger showing the current order,
 * opening a menu of radio items with the check at the end.
 */
export function SortMenu({ className, ...list }: SortMenuProps) {
  const t = useTranslations("products");
  const [openWith, setOpenWith] = useState<SortMenuFocus | null>(null);
  const open = openWith !== null;
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const active = list.sortOptions.find(
    (option) => option.id === list.activeSortBy,
  );
  const label = active ? getSortOptionLabel(active, t) : t("sort");

  return (
    <>
      <TriggerButton
        ref={setTrigger}
        aria-label={t("sort")}
        aria-expanded={open}
        aria-haspopup="menu"
        data-open={open ? "" : undefined}
        onClick={(event) => {
          // A click from the keyboard has no click count.
          const focus = event.detail === 0 ? "first" : "popup";
          setOpenWith(open ? null : focus);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          setOpenWith(event.key === "ArrowUp" ? "last" : "first");
        }}
        onPointerEnter={preloadSortMenuList}
        onFocus={preloadSortMenuList}
        className={cn(
          getFilterButtonClassName(false, "h-10 min-w-40 px-3"),
          "group shrink-0 justify-between",
          className,
        )}
      >
        <span>{label}</span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 transition-transform group-data-[open]:rotate-180 motion-reduce:transition-none"
        />
      </TriggerButton>

      <LazyOverlay
        load={importOverlay}
        open={open}
        onCancel={() => setOpenWith(null)}
      >
        {(SortMenuList) => (
          <SortMenuList
            {...list}
            trigger={trigger}
            openWith={openWith}
            onClose={() => setOpenWith(null)}
          />
        )}
      </LazyOverlay>
    </>
  );
}
