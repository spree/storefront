"use client";

import { useTranslations } from "next-intl";
import {
  AccountContentSkeleton,
  AccountShellSkeleton,
} from "./AccountSkeletons";

/**
 * An account section's loading state. A client component, so its label comes
 * from the messages already on the page: a route's loading.tsx must not read
 * the request (its locale included), or the navigation can't paint at once.
 */
export function AccountSectionLoading() {
  const t = useTranslations("common");

  return <AccountContentSkeleton label={t("loading")} />;
}

/** The whole account page's loading state, for the session check above it. */
export function AccountShellLoading() {
  const t = useTranslations("common");

  return <AccountShellSkeleton label={t("loading")} />;
}
