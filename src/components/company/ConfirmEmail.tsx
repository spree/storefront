"use client";

import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { type FormEvent, useState, useTransition } from "react";
import {
  AccountField,
  accountAuthInputClassName,
  accountAuthLabelClassName,
  accountInlineLinkClassName,
} from "@/components/account/AccountUi";
import {
  AuthMessage,
  AuthShell,
  AuthSubmitButton,
} from "@/components/account/AuthShell";
import { Button } from "@/components/ui/button";
import { Mail } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { COMPANY_REGISTRATION_PATH } from "@/lib/companies";
import {
  confirmEmail,
  type EmailConfirmationResult,
  requestEmailConfirmation,
} from "@/lib/data/email-confirmation";
import { buildAccountLoginHref } from "@/lib/utils/account-redirect";
import { extractBasePath } from "@/lib/utils/path";
import { ResendAnswer } from "./ResendConfirmation";

/**
 * The page a confirmation email opens, signed in or not. Nothing is confirmed
 * by opening it: some mail scanners open links and run the page's scripts, so
 * it takes a press of a button. Without a token it offers the email again.
 *
 * Its links are plain ones, which open a new document: analytics stays off in
 * one that has shown a token (`ThirdPartyScripts`).
 */
export function ConfirmEmail({
  token,
  companyNext = false,
}: {
  token: string;
  /** Whether someone in this browser has yet to register their company. */
  companyNext?: boolean;
}) {
  const t = useTranslations("emailConfirmation");
  const basePath = extractBasePath(usePathname());
  const { user, loading, refreshUser } = useAuth();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<EmailConfirmationResult | null>(null);

  const confirm = () => {
    setResult(null);
    startTransition(async () => {
      const answer = await confirmEmail(token).catch(
        () => ({ success: false, reason: "error" }) as const,
      );
      setResult(answer);
      if (answer.success) await refreshUser();
    });
  };

  if (loading) return <AuthShell title={t("loading")} />;

  if (result?.success) {
    return (
      <AuthShell
        title={t("confirmedTitle")}
        description={
          user
            ? t("confirmedDescription")
            : companyNext
              ? t("confirmedCompanyNext")
              : t("confirmedSignedOutDescription")
        }
      >
        <Button asChild className="w-full">
          <a
            href={buildAccountLoginHref(
              basePath,
              !user && companyNext
                ? `${basePath}${COMPANY_REGISTRATION_PATH}`
                : null,
            )}
          >
            {user ? t("goToAccount") : t("signIn")}
          </a>
        </Button>
      </AuthShell>
    );
  }

  const invalid = result?.success === false && result.reason === "invalid";
  if (!token || invalid) {
    return (
      <RequestLink
        title={invalid ? t("invalidTitle") : t("requestTitle")}
        description={
          invalid ? t("invalidDescription") : t("requestDescription")
        }
        initialEmail={user?.email ?? ""}
      />
    );
  }

  return (
    <AuthShell title={t("title")} description={t("description")}>
      <div className="space-y-5">
        {result && (
          <AuthMessage tone="error">
            {result.reason === "too_many"
              ? t("tooMany", { minutes: result.retryAfterMinutes ?? 1 })
              : t("failed")}
          </AuthMessage>
        )}
        <Button
          className="w-full"
          disabled={pending}
          data-agent-confirm={t("title")}
          onClick={confirm}
        >
          {pending ? t("confirming") : t("confirm")}
        </Button>
      </div>
    </AuthShell>
  );
}

/** Asks for another link, for whichever address the person registered with. */
function RequestLink({
  title,
  description,
  initialEmail,
}: {
  title: string;
  description: string;
  initialEmail: string;
}) {
  const t = useTranslations("emailConfirmation");
  const basePath = extractBasePath(usePathname());
  const [email, setEmail] = useState(initialEmail);
  const [pending, startTransition] = useTransition();
  const [answer, setAnswer] = useState<{
    result: EmailConfirmationResult;
    email: string;
  } | null>(null);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    setAnswer(null);
    startTransition(async () => {
      const result = await requestEmailConfirmation(address).catch(
        () => ({ success: false, reason: "error" }) as const,
      );
      setAnswer({ result, email: address });
    });
  };

  return (
    <AuthShell
      title={title}
      description={description}
      footer={
        <a href={`${basePath}/account`} className={accountInlineLinkClassName}>
          {t("goToAccount")}
        </a>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {answer && (
          <AuthMessage tone={answer.result.success ? "success" : "error"}>
            <ResendAnswer {...answer} />
          </AuthMessage>
        )}
        <AccountField
          type="email"
          id="email"
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          disabled={pending}
          label={t("email")}
          className={accountAuthInputClassName}
          labelClassName={accountAuthLabelClassName}
          leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
        />
        <AuthSubmitButton disabled={pending}>
          {pending ? t("sending") : t("send")}
        </AuthSubmitButton>
      </form>
    </AuthShell>
  );
}
