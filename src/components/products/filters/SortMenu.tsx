"use client";

import { useTranslations } from "next-intl";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ChevronDown } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { getSortOptionLabel } from "@/lib/utils/filters";
import { getFilterButtonClassName } from "./filter-ui";

interface SortMenuProps {
  sortOptions: { id: string; label?: string | null }[];
  activeSortBy?: string;
  onSortChange: (sortBy: string) => void;
  className?: string;
}

/**
 * The listing's sort control: an outlined trigger showing the current order,
 * opening a menu of radio items with the check at the end.
 */
export function SortMenu({
  sortOptions,
  activeSortBy,
  onSortChange,
  className,
}: SortMenuProps) {
  const t = useTranslations("products");
  const active = sortOptions.find((option) => option.id === activeSortBy);
  const label = active ? getSortOptionLabel(active, t) : t("sort");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("sort")}
        className={cn(
          getFilterButtonClassName(false, "h-10 min-w-40 px-3"),
          "group shrink-0 justify-between",
          className,
        )}
      >
        <span>{label}</span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
        />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-auto max-h-[min(24rem,var(--radix-dropdown-menu-content-available-height))] min-w-56 rounded-none border border-foreground p-1 shadow-sm ring-0"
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
              className="rounded-none py-2.5 pr-8 pl-3 text-sm font-light text-muted-foreground focus:bg-muted focus:text-foreground data-[state=checked]:text-foreground"
            >
              {getSortOptionLabel(option, t)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
