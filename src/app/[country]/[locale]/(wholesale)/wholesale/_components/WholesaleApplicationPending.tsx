"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { accountEyebrowClassName } from "@/components/account/AccountUi";
import { AuthShell } from "@/components/account/AuthShell";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Clock, LogOut, Mail } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";

interface WholesaleApplicationPendingProps {
  basePath: string;
  customerName: string;
  email: string;
}

/**
 * Shown to a signed-in customer who is not (yet) in the Wholesale group. The
 * demo "approval" is an admin adding them to the group; until then they see
 * what's on file and what happens next.
 */
export function WholesaleApplicationPending({
  basePath,
  customerName,
  email,
}: WholesaleApplicationPendingProps) {
  const t = useTranslations("wholesale");
  const { logout } = useAuth();

  return (
    <AuthShell
      label={t("badge")}
      title={t("pending.title")}
      description={t("pending.description")}
    >
      <div className="space-y-8">
        <dl className="divide-y divide-border border-y border-border text-body font-light">
          <div className="flex justify-between gap-4 py-3">
            <dt className={accountEyebrowClassName}>
              {t("pending.nameLabel")}
            </dt>
            <dd className="min-w-0 break-words text-right text-foreground">
              {customerName}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className={accountEyebrowClassName}>
              {t("pending.emailLabel")}
            </dt>
            <dd className="min-w-0 break-words text-right text-foreground">
              {email}
            </dd>
          </div>
        </dl>

        <div className="space-y-3 text-body font-light text-muted-foreground">
          <p className="flex gap-3">
            <Clock aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
            {t("pending.whatNext")}
          </p>
          <p className="flex gap-3">
            <Mail aria-hidden="true" className="mt-1 h-4 w-4 shrink-0" />
            {t("pending.support")}
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <Button asChild variant="outline" className="sm:flex-1">
            <Link href={basePath}>
              <ArrowLeft aria-hidden="true" />
              {t("nav.backToStore")}
            </Link>
          </Button>
          <Button
            variant="ghost"
            className="sm:flex-1"
            onClick={() => logout()}
          >
            <LogOut aria-hidden="true" />
            {t("nav.signOut")}
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
