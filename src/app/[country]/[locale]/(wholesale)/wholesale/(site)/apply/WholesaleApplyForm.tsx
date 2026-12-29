"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  AccountField,
  accountAuthInputClassName,
  accountAuthLabelClassName,
  accountInlineLinkClassName,
} from "@/components/account/AccountUi";
import {
  AuthMessage,
  AuthShell,
  AuthStatus,
  AuthSubmitButton,
} from "@/components/account/AuthShell";
import { PasswordField } from "@/components/account/PasswordField";
import { CustomFields } from "@/components/custom-fields/CustomFields";
import { Button } from "@/components/ui/button";
import { Building2, Mail, Phone, User } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { useCustomFieldsForm } from "@/hooks/useCustomFieldsForm";
import type { ShopperFields } from "@/lib/custom-fields";
import { getRegistrationFields } from "@/lib/data/customer";
import { extractBasePath } from "@/lib/utils/path";
import { wholesaleSignInHref } from "@/lib/wholesale";

interface WholesaleApplyFormProps {
  /** The country in the URL. */
  country: string;
  /** The customer fields the store asks for. */
  customFields: ShopperFields;
}

/**
 * Wholesale application form. Registers a customer via the shared register flow
 * (phone is forwarded; company name persists as customer metadata, which the
 * merchant sees on the admin customer record). On success the buyer has an
 * account but is not yet in the Wholesale group — the demo "approval" is an
 * admin adding them — so we show a received/pending confirmation rather than
 * dropping them into the portal.
 */
export function WholesaleApplyForm({
  country,
  customFields,
}: WholesaleApplyFormProps) {
  const t = useTranslations("wholesale");
  const ta = useTranslations("account");
  const tr = useTranslations("register");
  const pathname = usePathname();
  const storeBase = extractBasePath(pathname);
  const wholesaleBase = `${storeBase}/wholesale`;
  const { register } = useAuth();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const customFieldsForm = useCustomFieldsForm(
    customFields,
    getRegistrationFields,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError(tr("passwordTooShort"));
      return;
    }

    const customFieldEntries = customFieldsForm.collect();
    if (!customFieldEntries) return;

    setSubmitting(true);
    try {
      const result = await register({
        email,
        password,
        password_confirmation: password,
        ...(firstName && { first_name: firstName }),
        ...(lastName && { last_name: lastName }),
        ...(phone && { phone }),
        // Company has no first-class customer column; persist it as metadata so
        // it reaches the applicant's admin record for the merchant's review.
        ...(company.trim() && { metadata: { company: company.trim() } }),
        ...(customFieldEntries.length > 0 && {
          custom_fields: customFieldEntries,
        }),
      });
      if (result.success) {
        setSubmitted(true);
      } else {
        setError(result.error ?? tr("registrationFailed"));
        customFieldsForm.refuse(result);
      }
    } catch {
      setError(tr("unexpectedError"));
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <AuthShell label={t("badge")} title={t("apply.receivedTitle")}>
        <AuthStatus tone="success" description={t("apply.receivedDescription")}>
          <Button asChild className="min-w-56">
            <Link href={wholesaleBase}>{t("apply.goToPortal")}</Link>
          </Button>
        </AuthStatus>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      label={t("badge")}
      title={t("apply.title")}
      description={t("apply.description")}
      supportingContent={
        <p>
          {t("apply.alreadyMember")}{" "}
          <Link
            href={wholesaleSignInHref(storeBase)}
            className={accountInlineLinkClassName}
          >
            {t("signInWall.submit")}
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <AuthMessage tone="error">{error}</AuthMessage>}

        <div className="grid gap-5 sm:grid-cols-2">
          <AccountField
            id="apply-first"
            type="text"
            autoComplete="given-name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
            placeholder={tr("firstNamePlaceholder")}
            label={tr("firstName")}
            className={accountAuthInputClassName}
            labelClassName={accountAuthLabelClassName}
            leadingIcon={<User aria-hidden="true" className="h-4 w-4" />}
          />
          <AccountField
            id="apply-last"
            type="text"
            autoComplete="family-name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
            placeholder={tr("lastNamePlaceholder")}
            label={tr("lastName")}
            className={accountAuthInputClassName}
            labelClassName={accountAuthLabelClassName}
          />
        </div>

        <AccountField
          id="apply-company"
          type="text"
          autoComplete="organization"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          required
          placeholder={t("apply.companyPlaceholder")}
          label={t("apply.companyLabel")}
          className={accountAuthInputClassName}
          labelClassName={accountAuthLabelClassName}
          leadingIcon={<Building2 aria-hidden="true" className="h-4 w-4" />}
        />

        <AccountField
          id="apply-phone"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder={t("apply.phonePlaceholder")}
          label={t("apply.phoneLabel")}
          className={accountAuthInputClassName}
          labelClassName={accountAuthLabelClassName}
          leadingIcon={<Phone aria-hidden="true" className="h-4 w-4" />}
        />

        <AccountField
          id="apply-email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder="you@company.com"
          label={ta("email")}
          className={accountAuthInputClassName}
          labelClassName={accountAuthLabelClassName}
          leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
        />

        <PasswordField
          id="apply-password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          placeholder="••••••••"
          label={ta("password")}
        />

        <CustomFields
          form={customFieldsForm}
          country={country}
          disabled={submitting}
        />

        <AuthSubmitButton disabled={submitting}>
          {submitting ? tr("creatingAccount") : t("apply.submit")}
        </AuthSubmitButton>
      </form>
    </AuthShell>
  );
}
