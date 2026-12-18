"use client";

import { useTranslations } from "next-intl";
import { AccountContentSkeleton } from "./AccountSkeletons";

/**
 * An account section's loading state. A client component, so its label comes
 * from the messages already on the page: a route's loading.tsx must not read
 * the request (its locale included), or the navigation can't paint at once.
 */
export function AccountSectionLoading() {
  const t = useTranslations("common");

  return <AccountContentSkeleton label={t("loading")} />;
}
