"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  AccountField,
  accountAuthInputClassName,
  accountAuthLabelClassName,
} from "@/components/account/AccountUi";
import { AuthMessage, AuthSubmitButton } from "@/components/account/AuthShell";
import { PasswordField } from "@/components/account/PasswordField";
import { CustomFields } from "@/components/custom-fields/CustomFields";
import { PolicyConsent } from "@/components/policy/PolicyConsent";
import { Mail, User } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { useCustomFieldsForm } from "@/hooks/useCustomFieldsForm";
import type { ShopperFields } from "@/lib/custom-fields";
import { getRegistrationFields } from "@/lib/data/customer";

interface RegistrationFormProps {
  /** The country in the URL. */
  country: string;
  /** The customer fields the store asks for. */
  customFields: ShopperFields;
  /**
   * The company invitation being accepted. The account gets the email it
   * names, and joins the company as it is created.
   */
  invitation?: { token: string; email: string };
  /**
   * Called once the customer is registered. They are signed in, unless the
   * store wants the address in `unconfirmedEmail` confirmed first.
   */
  onRegistered: (unconfirmedEmail?: string) => void;
}

/**
 * Everything a store asks a new customer for: name, email, password, its
 * custom fields and agreement to its policies.
 */
export function RegistrationForm({
  country,
  customFields,
  invitation,
  onRegistered,
}: RegistrationFormProps) {
  const t = useTranslations("register");
  const ta = useTranslations("account");
  const { register } = useAuth();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState(invitation?.email ?? "");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [policyConsent, setPolicyConsent] = useState(false);
  const [policyError, setPolicyError] = useState(false);
  const customFieldsForm = useCustomFieldsForm(
    customFields,
    getRegistrationFields,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== passwordConfirmation) {
      setError(t("passwordsDontMatch"));
      return;
    }

    if (password.length < 6) {
      setError(t("passwordTooShort"));
      return;
    }

    if (!policyConsent) {
      setPolicyError(true);
      setError(ta("policyConsentRequired"));
      document
        .getElementById("policy-consent")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      document.getElementById("policy-consent")?.focus();
      return;
    }

    const customFieldEntries = customFieldsForm.collect();
    if (!customFieldEntries) return;

    setSubmitting(true);

    try {
      const result = await register(
        {
          email,
          password,
          password_confirmation: passwordConfirmation,
          ...(firstName && { first_name: firstName }),
          ...(lastName && { last_name: lastName }),
          // The form only submits once the box is ticked; Spree records the
          // agreement as a terms_of_service consent only when this is true.
          terms_of_service: policyConsent,
          ...(customFieldEntries.length > 0 && {
            custom_fields: customFieldEntries,
          }),
        },
        invitation?.token,
      );
      if (result.success) {
        onRegistered(result.confirmEmail ? email : undefined);
      } else {
        setError(result.error || t("registrationFailed"));
        customFieldsForm.refuse(result);
      }
    } catch {
      setError(t("unexpectedError"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && <AuthMessage tone="error">{error}</AuthMessage>}

      <div className="grid gap-5 sm:grid-cols-2">
        <AccountField
          type="text"
          id="firstName"
          autoComplete="given-name"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          required
          disabled={submitting}
          placeholder={t("firstNamePlaceholder")}
          label={t("firstName")}
          className={accountAuthInputClassName}
          labelClassName={accountAuthLabelClassName}
          leadingIcon={<User aria-hidden="true" className="h-4 w-4" />}
        />
        <AccountField
          type="text"
          id="lastName"
          autoComplete="family-name"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          required
          disabled={submitting}
          placeholder={t("lastNamePlaceholder")}
          label={t("lastName")}
          className={accountAuthInputClassName}
          labelClassName={accountAuthLabelClassName}
        />
      </div>

      <AccountField
        type="email"
        autoComplete="email"
        inputMode="email"
        spellCheck={false}
        id="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        readOnly={invitation !== undefined}
        disabled={submitting}
        placeholder={t("emailPlaceholder")}
        label={ta("email")}
        className={accountAuthInputClassName}
        labelClassName={accountAuthLabelClassName}
        leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
      />

      <PasswordField
        id="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
        minLength={6}
        disabled={submitting}
        placeholder="••••••••"
        label={ta("password")}
      />

      <PasswordField
        id="passwordConfirmation"
        autoComplete="new-password"
        value={passwordConfirmation}
        onChange={(e) => setPasswordConfirmation(e.target.value)}
        required
        minLength={6}
        disabled={submitting}
        placeholder="••••••••"
        label={t("confirmPassword")}
      />

      <CustomFields
        form={customFieldsForm}
        country={country}
        disabled={submitting}
      />

      <PolicyConsent
        checked={policyConsent}
        onCheckedChange={(checked) => {
          setPolicyConsent(checked);
          if (checked) setPolicyError(false);
        }}
        error={policyError}
      />

      <AuthSubmitButton disabled={submitting}>
        {submitting ? t("creatingAccount") : t("createAccount")}
      </AuthSubmitButton>
    </form>
  );
}
