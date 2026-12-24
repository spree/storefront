"use client";

import { useTranslations } from "next-intl";
import type { MouseEvent, ReactNode } from "react";
import { SearchBar } from "@/components/search/SearchBar";
import {
  Sheet,
  SheetCloseButton,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useOpenOnceMounted } from "@/hooks/useLazyOverlay";

interface SearchDrawerProps {
  basePath: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Shown before a query is typed (e.g. category links). */
  suggestions?: ReactNode;
}

/** The search drawer, from the right. Loaded by `SearchToggle`. */
export function SearchDrawer({
  basePath,
  open,
  onOpenChange,
  suggestions,
}: SearchDrawerProps) {
  const t = useTranslations("header");
  const sheetOpen = useOpenOnceMounted(open);
  const close = () => onOpenChange(false);

  // A link among the suggestions navigates away: close the drawer with it.
  const handleSuggestionsClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("a[href]")) {
      close();
    }
  };

  return (
    <Sheet open={sheetOpen} onOpenChange={onOpenChange}>
      <SheetContent side="right" showCloseButton={false} initialFocus="input">
        <SheetHeader className="min-h-16 justify-between border-b border-border px-5 sm:px-6 xl:min-h-18">
          <SheetTitle className="text-body font-light">
            {t("search")}
          </SheetTitle>
          <SheetCloseButton aria-label={t("closeSearch")} />
        </SheetHeader>
        {open && (
          <SearchBar
            basePath={basePath}
            onNavigate={close}
            suggestions={
              suggestions ? (
                <div onClick={handleSuggestionsClick}>{suggestions}</div>
              ) : null
            }
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
