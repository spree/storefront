"use client";

import { useTranslations } from "next-intl";
import {
  AccountField,
  accountAuthInputClassName,
  accountAuthLabelClassName,
} from "@/components/account/AccountUi";
import { PasswordField } from "@/components/account/PasswordField";
import type { RegistrationFormState } from "@/components/account/useRegistrationForm";
import { CustomFields } from "@/components/custom-fields/CustomFields";
import { PolicyConsent } from "@/components/policy/PolicyConsent";
import { Mail, User } from "@/components/ui/icons";

/** The new customer's name, email, password and the store's custom fields. */
export function RegistrationFields({
  form,
  country,
  disabled,
}: {
  form: RegistrationFormState;
  /** The country in the URL. */
  country: string;
  disabled: boolean;
}) {
  const t = useTranslations("register");
  const ta = useTranslations("account");

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <AccountField
          type="text"
          id={`${form.id}-firstName`}
          autoComplete="given-name"
          value={form.firstName}
          onChange={(e) => form.setFirstName(e.target.value)}
          required
          disabled={disabled}
          placeholder={t("firstNamePlaceholder")}
          label={t("firstName")}
          className={accountAuthInputClassName}
          labelClassName={accountAuthLabelClassName}
          leadingIcon={<User aria-hidden="true" className="h-4 w-4" />}
        />
        <AccountField
          type="text"
          id={`${form.id}-lastName`}
          autoComplete="family-name"
          value={form.lastName}
          onChange={(e) => form.setLastName(e.target.value)}
          required
          disabled={disabled}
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
        id={`${form.id}-email`}
        value={form.email}
        onChange={(e) => form.setEmail(e.target.value)}
        required
        readOnly={form.emailFixed}
        disabled={disabled}
        placeholder={t("emailPlaceholder")}
        label={ta("email")}
        className={accountAuthInputClassName}
        labelClassName={accountAuthLabelClassName}
        leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
      />

      <PasswordField
        id={`${form.id}-password`}
        autoComplete="new-password"
        value={form.password}
        onChange={(e) => form.setPassword(e.target.value)}
        required
        minLength={6}
        disabled={disabled}
        placeholder="••••••••"
        label={ta("password")}
      />

      <PasswordField
        id={`${form.id}-passwordConfirmation`}
        autoComplete="new-password"
        value={form.passwordConfirmation}
        onChange={(e) => form.setPasswordConfirmation(e.target.value)}
        required
        minLength={6}
        disabled={disabled}
        placeholder="••••••••"
        label={t("confirmPassword")}
      />

      <CustomFields
        form={form.customFieldsForm}
        country={country}
        disabled={disabled}
      />
    </>
  );
}

/** Agreement to the store's policies, which every new customer has to give. */
export function RegistrationConsent({ form }: { form: RegistrationFormState }) {
  return (
    <PolicyConsent
      id={form.policyConsentId}
      checked={form.policyConsent}
      onCheckedChange={form.setPolicyConsent}
      error={form.policyError}
    />
  );
}
