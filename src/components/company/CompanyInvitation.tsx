"use client";

import type { CompanyInvitation as Invitation } from "@spree/sdk";
import { usePathname, useRouter } from "next/navigation";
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
import { ConfirmBeforeSignIn } from "@/components/account/ConfirmBeforeSignIn";
import { PasswordField } from "@/components/account/PasswordField";
import { RegistrationForm } from "@/components/account/RegistrationForm";
import { Button } from "@/components/ui/button";
import { Mail } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { companyPath, invitationStep, roleLabel } from "@/lib/companies";
import type { ShopperFields } from "@/lib/custom-fields";
import {
  acceptCompanyInvitation,
  type CompanyInvitationLookup,
} from "@/lib/data/companies";
import { extractBasePath } from "@/lib/utils/path";
import { useCompanyAction } from "./useCompanyAction";

interface CompanyInvitationProps {
  token: string;
  lookup: CompanyInvitationLookup;
  country: string;
  /** The customer fields the store asks a new customer for. */
  customFields: ShopperFields;
}

/**
 * The page an invitation email opens. Nobody joins by opening it: some mail
 * scanners open links and run the page's scripts, so joining takes a press of
 * a button. A new person registers here first, and joins in the same step.
 *
 * Its links are plain ones, which open a new document: analytics stays off in
 * one that has shown an invitation (`ThirdPartyScripts`).
 */
export function CompanyInvitation({
  token,
  lookup,
  country,
  customFields,
}: CompanyInvitationProps) {
  const t = useTranslations("companyInvitation");
  const router = useRouter();
  const basePath = extractBasePath(usePathname());
  const { user, loading, logout } = useAuth();
  const { pending: joining, run } = useCompanyAction();
  const [retrying, startRetry] = useTransition();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Kept once joined: the token is spent, so asking about it again says the
  // invitation is not valid.
  const [joined, setJoined] = useState<{ id: string; name: string } | null>(
    null,
  );

  const showJoined = ({ company_id, company }: Invitation) =>
    setJoined({ id: company_id, name: company?.name ?? "" });

  const join = (invitation: Invitation) => {
    setError(null);
    run(() => acceptCompanyInvitation(token), {
      onSuccess: () => showJoined(invitation),
      onRefused: setError,
    });
  };

  const backToStore = (
    <a href={basePath || "/"} className={accountInlineLinkClassName}>
      {t("backToStore")}
    </a>
  );

  if (joined) {
    return (
      <AuthShell
        title={t("joined", { company: joined.name })}
        description={t("joinedDescription")}
      >
        <Button asChild className="w-full">
          <a href={companyPath(basePath, joined.id)}>{t("openCompany")}</a>
        </Button>
      </AuthShell>
    );
  }

  if (loading || joining) {
    return <AuthShell title={joining ? t("joining") : t("loading")} />;
  }

  if (!lookup.found) {
    return lookup.reason !== "error" ? (
      <AuthShell
        title={t(`${lookup.reason}.title`)}
        description={t(`${lookup.reason}.description`)}
        footer={
          <a
            href={`${basePath}/account`}
            className={accountInlineLinkClassName}
          >
            {t("goToAccount")}
          </a>
        }
      />
    ) : (
      <AuthShell
        title={t("loadError")}
        description={t("loadErrorDescription")}
        footer={backToStore}
      >
        <Button
          className="w-full"
          disabled={retrying}
          onClick={() => startRetry(() => router.refresh())}
        >
          {t("retry")}
        </Button>
      </AuthShell>
    );
  }

  const { invitation } = lookup;
  const company = invitation.company?.name ?? "";
  const { email } = invitation;
  const step = invitationStep(invitation, user);

  if (step === "wrong_account") {
    return (
      <AuthShell
        title={t("wrongAccount")}
        description={t("wrongAccountDescription", {
          invited: email,
          current: user?.email ?? "",
        })}
        footer={backToStore}
      >
        <Button
          className="w-full"
          disabled={signingOut}
          onClick={async () => {
            setSigningOut(true);
            await logout().finally(() => setSigningOut(false));
          }}
        >
          {signingOut ? t("signingOut") : t("switchAccount")}
        </Button>
      </AuthShell>
    );
  }

  const title = t("title", { company });
  const role = roleLabel(invitation.role);

  if (step === "join") {
    return (
      <AuthShell
        title={title}
        description={t("joinDescription", { company, role, email })}
        footer={backToStore}
      >
        <div className="space-y-5">
          {error && <AuthMessage tone="error">{error}</AuthMessage>}
          <Button
            className="w-full"
            data-agent-confirm={title}
            onClick={() => join(invitation)}
          >
            {t("accept")}
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <IdentifyInvitee
      title={title}
      description={t("identifyDescription", { company, role })}
      invitation={{ token, email }}
      country={country}
      customFields={customFields}
      onRegistered={() => showJoined(invitation)}
      onSignedIn={() => join(invitation)}
    />
  );
}

interface IdentifyInviteeProps {
  title: string;
  description: string;
  invitation: { token: string; email: string };
  country: string;
  customFields: ShopperFields;
  /** Called once a new person has registered, which also joins the company. */
  onRegistered: () => void;
  /** Called once a person with an account is signed in, and has yet to join. */
  onSignedIn: () => void;
}

/** Registers the person invited, or signs them in when they have an account. */
function IdentifyInvitee({
  title,
  description,
  invitation,
  country,
  customFields,
  onRegistered,
  onSignedIn,
}: IdentifyInviteeProps) {
  const t = useTranslations("companyInvitation");
  const tr = useTranslations("register");
  const [hasAccount, setHasAccount] = useState(false);

  return (
    <AuthShell
      title={title}
      description={description}
      supportingContent={
        <p>
          {hasAccount ? t("noAccount") : tr("alreadyHaveAccount")}{" "}
          <button
            type="button"
            className={`${accountInlineLinkClassName} cursor-pointer`}
            onClick={() => setHasAccount(!hasAccount)}
          >
            {hasAccount ? tr("createAccount") : tr("signIn")}
          </button>
        </p>
      }
    >
      {hasAccount ? (
        <InviteeSignIn email={invitation.email} onSignedIn={onSignedIn} />
      ) : (
        <RegistrationForm
          country={country}
          customFields={customFields}
          invitation={invitation}
          onRegistered={onRegistered}
        />
      )}
    </AuthShell>
  );
}

function InviteeSignIn({
  email,
  onSignedIn,
}: {
  email: string;
  onSignedIn: () => void;
}) {
  const t = useTranslations("account");
  const { login } = useAuth();
  const basePath = extractBasePath(usePathname());
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setUnconfirmed(false);
    setSubmitting(true);
    const result = await login(email, password).catch(() => null);
    setSubmitting(false);
    if (result?.success) onSignedIn();
    else if (result?.confirmEmail) setUnconfirmed(true);
    else setError(result?.error || t("invalidCredentials"));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && <AuthMessage tone="error">{error}</AuthMessage>}
      {unconfirmed && <ConfirmBeforeSignIn email={email} />}
      <AccountField
        type="email"
        id="email"
        autoComplete="username"
        value={email}
        readOnly
        label={t("email")}
        className={accountAuthInputClassName}
        labelClassName={accountAuthLabelClassName}
        leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
      />
      <div className="space-y-2">
        <PasswordField
          id="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          disabled={submitting}
          placeholder="••••••••"
          label={t("password")}
        />
        <div className="flex justify-end">
          <a
            href={`${basePath}/account/forgot-password`}
            className={accountInlineLinkClassName}
          >
            {t("forgotPassword")}
          </a>
        </div>
      </div>
      <AuthSubmitButton disabled={submitting}>
        {submitting ? t("signingIn") : t("signIn")}
      </AuthSubmitButton>
    </form>
  );
}
