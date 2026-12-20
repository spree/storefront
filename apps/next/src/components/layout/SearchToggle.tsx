"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { type MouseEvent, type ReactNode, useState } from "react";
import { headerIconActionClass } from "@/components/layout/link-styles";
import { Search } from "@/components/ui/icons";
import {
  Sheet,
  SheetCloseButton,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

const loadSearchBar = () => import("@/components/search/SearchBar");

/** Start downloading the search bar on intent, so opening it skips the skeleton. */
const preloadSearchBar = (): void => {
  void loadSearchBar();
};

const SearchBar = dynamic(
  () =>
    loadSearchBar().then((mod) => ({
      default: mod.SearchBar,
    })),
  {
    loading: () => (
      <div className="px-5 sm:px-6">
        <div className="h-9 w-full animate-pulse border-b border-border bg-muted motion-reduce:animate-none" />
      </div>
    ),
  },
);

interface SearchToggleProps {
  basePath: string;
  /** Shown in the drawer before a query is typed (e.g. category links). */
  suggestions?: ReactNode;
}

/**
 * The header search action, a magnifier icon, and the drawer it opens from
 * the right.
 */
export function SearchToggle({ basePath, suggestions }: SearchToggleProps) {
  const t = useTranslations("header");
  const [open, setOpen] = useState(false);

  const close = () => setOpen(false);

  // A link among the suggestions navigates away: close the drawer with it.
  const handleSuggestionsClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("a[href]")) {
      close();
    }
  };

  return (
    <>
      <button
        type="button"
        aria-label={t("openSearch")}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        onPointerEnter={preloadSearchBar}
        onFocus={preloadSearchBar}
        className={headerIconActionClass}
      >
        <Search aria-hidden="true" className="size-6" />
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" showCloseButton={false}>
          <SheetHeader className="min-h-16 justify-between border-b border-border px-5 sm:px-6 xl:min-h-18">
            <SheetTitle className="text-body font-light">
              {t("search")}
            </SheetTitle>
            <SheetCloseButton aria-label={t("closeSearch")} />
          </SheetHeader>
          {open && (
            <SearchBar
              basePath={basePath}
              autoFocus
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
    </>
  );
}
