"use client";

import { useTranslations } from "next-intl";
import { AuthShellSkeleton } from "@/components/account/AccountSkeletons";

export default function WholesaleSignInLoading(): React.JSX.Element {
  const t = useTranslations("common");
  return <AuthShellSkeleton label={t("loading")} />;
}
