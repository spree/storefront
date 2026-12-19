"use client";

import type { DataRequest } from "@spree/sdk";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { accountInlineLinkClassName } from "@/components/account/AccountUi";
import {
  AuthMessage,
  AuthShell,
  AuthStatus,
} from "@/components/account/AuthShell";
import { Button } from "@/components/ui/button";
import { confirmDataRequest, getDataRequest } from "@/lib/data/data-requests";
import { extractBasePath } from "@/lib/utils/path";

type PageState =
  | { step: "loading" }
  | { step: "invalid" }
  | { step: "error" }
  | { step: "ready"; dataRequest: DataRequest };

// The request is confirmed only when the person presses the button, never on
// load: some mail scanners open links and run the page's scripts, and an
// erasure cannot be undone.
export default function ConfirmDataRequestPage() {
  const t = useTranslations("dataRequestConfirmation");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = extractBasePath(pathname);
  // Read once: the token is removed from the address bar right after.
  const [token] = useState(() => searchParams.get("token"));

  const [state, setState] = useState<PageState>({ step: "loading" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) {
      setState({ step: "invalid" });
      return;
    }

    setState({ step: "loading" });
    const lookup = await getDataRequest(token);
    if (!lookup.found) {
      setState({ step: lookup.reason });
    } else if (lookup.dataRequest.status === "lapsed") {
      setState({ step: "invalid" });
    } else {
      setState({ step: "ready", dataRequest: lookup.dataRequest });
    }
  }, [token]);

  useEffect(() => {
    if (token) window.history.replaceState(null, "", window.location.pathname);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const handleConfirm = async () => {
    if (!token) return;

    setError(null);
    setSubmitting(true);

    try {
      const result = await confirmDataRequest(token);
      if (result.success) {
        setState({ step: "ready", dataRequest: result.dataRequest });
      } else {
        setError(result.error || t("genericError"));
      }
    } catch {
      setError(t("genericError"));
    } finally {
      setSubmitting(false);
    }
  };

  const backToStore = (
    <Link href={basePath || "/"} className={accountInlineLinkClassName}>
      {t("backToStore")}
    </Link>
  );

  if (state.step === "loading") {
    return <AuthShell title={t("loading")} />;
  }

  if (state.step === "invalid") {
    return (
      <AuthShell
        title={t("invalidLink")}
        description={t("invalidLinkDescription")}
        footer={backToStore}
      />
    );
  }

  if (state.step === "error") {
    return (
      <AuthShell
        title={t("loadError")}
        description={t("loadErrorDescription")}
        footer={backToStore}
      >
        <Button className="w-full" onClick={load}>
          {t("retry")}
        </Button>
      </AuthShell>
    );
  }

  const { dataRequest } = state;
  // A kind this page has no copy for reads as an access request.
  const kind = dataRequest.kind === "erasure" ? "erasure" : "access";

  if (dataRequest.status === "failed") {
    return (
      <AuthShell
        title={t("failed")}
        description={t("failedDescription")}
        footer={backToStore}
      />
    );
  }

  if (dataRequest.status !== "awaiting_confirmation") {
    const completed = dataRequest.status === "completed";
    const description = !completed
      ? t(`${kind}.confirmedDescription`)
      : kind === "erasure"
        ? t("erasure.completedDescription")
        : dataRequest.download_url
          ? t("access.readyDescription")
          : t("access.expiredDescription");

    return (
      <AuthShell
        title={
          completed && kind === "access" && dataRequest.download_url
            ? t("access.readyTitle")
            : t("confirmed")
        }
        footer={backToStore}
      >
        <AuthStatus tone="success" description={description}>
          {completed && kind === "access" && dataRequest.download_url && (
            <Button asChild className="w-full">
              <a href={dataRequest.download_url}>{t("access.download")}</a>
            </Button>
          )}
        </AuthStatus>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title={t(`${kind}.title`)}
      description={t(`${kind}.description`)}
      footer={backToStore}
    >
      <div className="space-y-5">
        {kind === "erasure" && (
          <AuthMessage tone="error">{t("erasure.warning")}</AuthMessage>
        )}

        {error && <AuthMessage tone="error">{error}</AuthMessage>}

        <Button
          className="w-full"
          variant={kind === "erasure" ? "destructive" : "default"}
          // Erasure can't be undone, and access exposes all the shopper's
          // data: the agent bridge leaves both to the shopper.
          data-agent-confirm={t(`${kind}.confirm`)}
          disabled={submitting}
          onClick={handleConfirm}
        >
          {submitting ? t("confirming") : t(`${kind}.confirm`)}
        </Button>

        <p className="text-center text-body font-light text-muted-foreground">
          {t("ignore")}
        </p>
      </div>
    </AuthShell>
  );
}
