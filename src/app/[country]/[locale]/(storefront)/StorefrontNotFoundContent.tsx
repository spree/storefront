"use client";

import { useParams } from "next/navigation";
import { NotFoundContent } from "@/components/layout/NotFoundContent";

/** The not-found page in the country and language of the URL. */
export function StorefrontNotFoundContent({
  browsable,
}: {
  browsable: boolean;
}): React.JSX.Element {
  const { country, locale } = useParams<{ country: string; locale: string }>();
  return (
    <NotFoundContent basePath={`/${country}/${locale}`} browsable={browsable} />
  );
}
