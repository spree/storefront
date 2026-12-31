"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

interface NotFoundContentProps {
  basePath: string;
  /** False for a guest who has to sign in to see the store's products. */
  browsable?: boolean;
}

export function NotFoundContent({
  basePath,
  browsable = true,
}: NotFoundContentProps): React.JSX.Element {
  const t = useTranslations("notFound");

  return (
    <section className="mx-auto flex min-h-[calc(100vh-12rem)] w-full max-w-checkout items-center px-6 py-12 lg:px-14">
      <div className="w-full space-y-7 text-center">
        <div className="space-y-4">
          <p className="text-xs leading-4 font-normal uppercase text-muted-foreground">
            {t("eyebrow")}
          </p>
          <h1 className="text-2xl leading-tight font-normal break-words text-foreground md:text-3xl">
            {t("title")}
          </h1>
          <p className="mx-auto max-w-md text-xs leading-6 text-muted-foreground">
            {t("description")}
          </p>
        </div>
        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="min-h-12 min-w-52 px-8">
            <Link href={basePath}>{t("backHome")}</Link>
          </Button>
          {browsable && (
            <Button
              asChild
              size="lg"
              variant="secondary"
              className="min-h-12 min-w-52 px-8"
            >
              <Link href={`${basePath}/products`}>{t("browseProducts")}</Link>
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
