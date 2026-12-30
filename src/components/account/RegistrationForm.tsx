"use client";

import { useTranslations } from "next-intl";
import type { FormEvent } from "react";
import { AuthMessage, AuthSubmitButton } from "@/components/account/AuthShell";
import {
  RegistrationConsent,
  RegistrationFields,
} from "@/components/account/RegistrationFields";
import { useRegistrationForm } from "@/components/account/useRegistrationForm";
import type { ShopperFields } from "@/lib/custom-fields";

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
  const form = useRegistrationForm(customFields, invitation?.email);
  const { submitting, error } = form;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const params = form.collect();
    if (!params) return;
    const result = await form.submit(params, invitation?.token);
    if (result?.success) {
      onRegistered(result.confirmEmail ? params.email : undefined);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && <AuthMessage tone="error">{error}</AuthMessage>}
      <RegistrationFields form={form} country={country} disabled={submitting} />
      <RegistrationConsent form={form} />
      <AuthSubmitButton disabled={submitting}>
        {submitting ? t("creatingAccount") : t("createAccount")}
      </AuthSubmitButton>
    </form>
  );
}
