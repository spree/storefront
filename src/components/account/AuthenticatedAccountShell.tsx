"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { AccountShell } from "./AccountShell";
import { AccountShellSkeleton } from "./AccountSkeletons";

function SessionFallback() {
  const t = useTranslations("common");

  return <AccountShellSkeleton label={t("loading")} />;
}

interface AuthenticatedAccountShellProps {
  children: React.ReactNode;
  loginHref: string;
}

/**
 * The server layout rejects requests with no session credentials. This client
 * boundary verifies the remaining session before exposing account chrome and
 * preserves the existing refresh-token recovery flow.
 */
export function AuthenticatedAccountShell({
  children,
  loginHref,
}: AuthenticatedAccountShellProps) {
  const router = useRouter();
  const { isAuthenticated, loading } = useAuth();

  useEffect(() => {
    if (!loading && !isAuthenticated) router.replace(loginHref);
  }, [isAuthenticated, loading, loginHref, router]);

  // A rejected session never renders the account.
  if (!loading && !isAuthenticated) return <SessionFallback />;

  // While the session is checked, the page renders hidden behind the
  // skeleton rather than not at all: Next.js has to render every segment to
  // validate instant navigation, and the server already rendered the page
  // with the customer's data, so leaving it out hides nothing.
  return (
    <>
      {loading && <SessionFallback />}
      <div hidden={loading}>
        <AccountShell>{children}</AccountShell>
      </div>
    </>
  );
}
