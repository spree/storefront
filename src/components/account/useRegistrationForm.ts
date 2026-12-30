import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useCustomFieldsForm } from "@/hooks/useCustomFieldsForm";
import type { ShopperFields } from "@/lib/custom-fields";
import { getRegistrationFields } from "@/lib/data/customer";

type Register = ReturnType<typeof useAuth>["register"];
type RegistrationParams = Parameters<Register>[0];
type Registered = Awaited<ReturnType<Register>>;

/**
 * What a store asks a new customer for, and creating their account from it.
 * Render the inputs with `<RegistrationFields>` and `<RegistrationConsent>`.
 *
 * @param customFields the customer fields the store asks for.
 * @param invitedEmail the address a company invitation names, which the
 *   account gets.
 */
export function useRegistrationForm(
  customFields: ShopperFields,
  invitedEmail?: string,
) {
  const t = useTranslations("register");
  const ta = useTranslations("account");
  const { register } = useAuth();

  // Next.js keeps the page a visitor came from in the document, hidden, and it
  // may hold another form with the same fields.
  const id = useId();
  const policyConsentId = `${id}-policy-consent`;
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState(invitedEmail ?? "");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailRefused, setEmailRefused] = useState(false);
  const [policyConsent, setPolicyConsent] = useState(false);
  const [policyError, setPolicyError] = useState(false);
  const customFieldsForm = useCustomFieldsForm(
    customFields,
    getRegistrationFields,
  );

  return {
    /** Starts the id of every input. */
    id,
    policyConsentId,
    firstName,
    setFirstName,
    lastName,
    setLastName,
    email,
    setEmail,
    emailFixed: invitedEmail !== undefined,
    password,
    setPassword,
    passwordConfirmation,
    setPasswordConfirmation,
    policyConsent,
    setPolicyConsent: (checked: boolean): void => {
      setPolicyConsent(checked);
      if (!checked || !policyError) return;
      // The message above the form is about the box as well.
      setPolicyError(false);
      setError(null);
    },
    policyError,
    customFieldsForm,
    submitting,
    error,
    /** The store refused the email, such as one that has an account. */
    emailRefused,

    /** What to register with, or null when something is wrong, which shows. */
    collect: (): RegistrationParams | null => {
      setError(null);
      setPolicyError(false);
      setEmailRefused(false);

      if (password !== passwordConfirmation) {
        setError(t("passwordsDontMatch"));
        return null;
      }

      if (password.length < 6) {
        setError(t("passwordTooShort"));
        return null;
      }

      if (!policyConsent) {
        setPolicyError(true);
        setError(ta("policyConsentRequired"));
        const consent = document.getElementById(policyConsentId);
        consent?.scrollIntoView({ behavior: "smooth", block: "center" });
        consent?.focus();
        return null;
      }

      const customFieldEntries = customFieldsForm.collect();
      if (!customFieldEntries) return null;

      return {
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
      };
    },

    /**
     * Creates the account. A refusal shows on the form. Null means that no
     * answer came.
     */
    submit: async (
      ...args: Parameters<Register>
    ): Promise<Registered | null> => {
      setSubmitting(true);
      try {
        const result = await register(...args);
        if (result.success) return result;
        setError(result.error || t("registrationFailed"));
        setEmailRefused(result.emailRefused ?? false);
        customFieldsForm.refuse(result);
        return result;
      } catch {
        setError(t("unexpectedError"));
      } finally {
        setSubmitting(false);
      }
      return null;
    },
  };
}

export type RegistrationFormState = ReturnType<typeof useRegistrationForm>;
