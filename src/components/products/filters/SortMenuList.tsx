"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  createDropdownMenuController,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import { getSortOptionLabel } from "@/lib/utils/filters";

export interface SortMenuListProps {
  sortOptions: { id: string; label?: string | null }[];
  activeSortBy?: string;
  onSortChange: (sortBy: string) => void;
}

export type SortMenuFocus = "first" | "last" | "popup";

/** The menu `SortMenu` opens, beside its trigger. */
export function SortMenuList({
  sortOptions,
  activeSortBy,
  onSortChange,
  trigger,
  openWith,
  onClose,
}: SortMenuListProps & {
  trigger: HTMLElement | null;
  /** Open, with focus on the first or last item or, by pointer, the menu. */
  openWith: SortMenuFocus | null;
  onClose: () => void;
}) {
  const t = useTranslations("products");
  const [menu] = useState(() => createDropdownMenuController());

  // A menu whose own trigger opens it knows where to put focus. This one's
  // trigger is on the page before the menu's code is, so it says so here.
  useEffect(() => {
    if (openWith) {
      void menu.open({ anchor: trigger ?? undefined, focus: openWith });
    } else {
      menu.close();
    }
  }, [menu, openWith, trigger]);

  return (
    <DropdownMenu
      controller={menu}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DropdownMenuContent
        finalFocus={trigger ?? undefined}
        aria-label={t("sortBy")}
        align="end"
        sideOffset={8}
        className="w-auto max-h-[min(24rem,var(--available-height))] min-w-56 rounded-none border border-foreground p-1 shadow-sm ring-0"
      >
        <DropdownMenuRadioGroup
          aria-label={t("sortBy")}
          value={activeSortBy}
          onValueChange={onSortChange}
        >
          {sortOptions.map((option) => (
            <DropdownMenuRadioItem
              key={option.id}
              value={option.id}
              className="rounded-none py-2.5 pr-8 pl-3 text-sm font-light text-muted-foreground data-highlighted:bg-muted data-highlighted:text-foreground data-checked:text-foreground"
            >
              {getSortOptionLabel(option, t)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
