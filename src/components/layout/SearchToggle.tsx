"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { headerIconActionClass } from "@/components/layout/link-styles";
import { Search } from "@/components/ui/icons";
import { LazyOverlay, preloadOverlay } from "@/components/ui/lazy-overlay";

const loadSearchDrawer = () => import("@/components/layout/SearchDrawer");

/** Start downloading the search drawer on intent, so it opens at once. */
const preloadSearchDrawer = (): void => {
  preloadOverlay(loadSearchDrawer);
};

const importOverlay = () => loadSearchDrawer().then((mod) => mod.SearchDrawer);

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
  const pathname = usePathname();
  const [lastPathname, setLastPathname] = useState(pathname);

  // A navigation closes it, so a drawer whose code is still loading doesn't
  // open on the next page.
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        aria-label={t("openSearch")}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        onPointerEnter={preloadSearchDrawer}
        onFocus={preloadSearchDrawer}
        className={headerIconActionClass}
      >
        <Search aria-hidden="true" className="size-6" />
      </button>

      <LazyOverlay
        load={importOverlay}
        open={open}
        onCancel={() => setOpen(false)}
      >
        {(SearchDrawer) => (
          <SearchDrawer
            basePath={basePath}
            open={open}
            onOpenChange={setOpen}
            suggestions={suggestions}
          />
        )}
      </LazyOverlay>
    </>
  );
}
