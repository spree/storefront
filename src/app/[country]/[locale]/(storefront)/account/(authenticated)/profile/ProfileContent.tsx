"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import {
  AccountField,
  AccountMessage,
  AccountPill,
  AccountSectionHeader,
  AccountSurface,
  accountAuthInputClassName,
  accountAuthLabelClassName,
} from "@/components/account/AccountUi";
import { PasswordField } from "@/components/account/PasswordField";
import { ResendConfirmation } from "@/components/company/ResendConfirmation";
import { CustomFields } from "@/components/custom-fields/CustomFields";
import { Button } from "@/components/ui/button";
import { CircleAlert, Hash, Mail, User } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { useCustomFieldsForm } from "@/hooks/useCustomFieldsForm";
import type { ShopperFields } from "@/lib/custom-fields";
import {
  getCustomer,
  getProfileFields,
  updateCustomer,
} from "@/lib/data/customer";
import { whileUsingCart } from "@/lib/utils/cart-lock";

interface ProfileContentProps {
  /** The country in the URL. */
  country: string;
  /** The customer fields the store asks for, with what the customer saved. */
  customFields: ShopperFields;
}

const UNREAD_FIELDS: ShopperFields = {
  definitions: [],
  values: {},
  failed: true,
  stale: true,
};

// Inner form component that resets when user changes (via key prop)
function ProfileForm({
  user,
  refreshUser,
  country,
  customFields,
}: ProfileContentProps & {
  user: {
    id: string;
    email: string;
    first_name?: string | null;
    last_name?: string | null;
  };
  refreshUser: () => Promise<boolean>;
}) {
  const t = useTranslations("profile");
  const ta = useTranslations("account");
  const tc = useTranslations("emailConfirmation");
  // Initialize form data from user props - no useEffect needed
  const [formData, setFormData] = useState({
    first_name: user.first_name || "",
    last_name: user.last_name || "",
    email: user.email || "",
  });
  const [currentPassword, setCurrentPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmEmail, setConfirmEmail] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // The session was last seen to be another customer's, so nothing typed here
  // may be saved with it until the customer is seen to be this one again.
  const [isOtherSession, setIsOtherSession] = useState(false);
  const customFieldsForm = useCustomFieldsForm(customFields, async () => {
    const fields = await getProfileFields();
    if (fields.customerId === undefined || fields.customerId === user.id) {
      return fields;
    }
    setIsOtherSession(true);
    // Another tab signed in as someone else. Reading the session again starts
    // this form over for them, rather than mixing their values with these.
    await refreshUser();
    return UNREAD_FIELDS;
  });

  const emailChanged = formData.email.trim() !== user.email;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPasswordError(null);

    const customFieldEntries = customFieldsForm.collect();
    if (!customFieldEntries) return;

    setSaving(true);

    if (isOtherSession) {
      const current = await getCustomer().catch(() => null);
      if (current?.id !== user.id) {
        await refreshUser();
        setError(t("failedToUpdate"));
        setSaving(false);
        return;
      }
      setIsOtherSession(false);
    }

    // A new address can change the companies they may buy for.
    const result = await whileUsingCart(() =>
      updateCustomer({
        ...formData,
        ...(emailChanged && { current_password: currentPassword }),
        ...(customFieldEntries.length > 0 && {
          custom_fields: customFieldEntries,
        }),
      }),
    );

    if (result.success) {
      toast.success(t("profileUpdated"));
      if (emailChanged) setConfirmEmail(result.confirmEmail);
      setCurrentPassword("");
      customFieldsForm.markSaved(customFieldEntries);
      await refreshUser();
    } else {
      customFieldsForm.refuse(result);
      const message = result.error || t("failedToUpdate");
      if (emailChanged && result.passwordRefused) {
        setPasswordError(message);
      } else {
        setError(message);
      }
    }

    setSaving(false);
  };

  const name = [user.first_name, user.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  const isDirty =
    formData.first_name !== (user.first_name || "") ||
    formData.last_name !== (user.last_name || "") ||
    emailChanged ||
    customFieldsForm.canSave;

  return (
    <div className="grid gap-6 xl:grid-cols-5">
      <AccountSurface className="xl:col-span-3">
        <AccountSectionHeader
          as="h1"
          title={t("profile")}
          description={ta("profileDescription")}
        />

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          {error && (
            <AccountMessage tone="error" role="alert">
              <CircleAlert
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <p>{error}</p>
            </AccountMessage>
          )}

          <div className="grid gap-5 sm:grid-cols-2">
            <AccountField
              type="text"
              id="first_name"
              autoComplete="given-name"
              value={formData.first_name}
              onChange={(e) =>
                setFormData({ ...formData, first_name: e.target.value })
              }
              disabled={saving}
              label={t("firstName")}
              className={accountAuthInputClassName}
              labelClassName={accountAuthLabelClassName}
              leadingIcon={<User aria-hidden="true" className="h-4 w-4" />}
            />
            <AccountField
              type="text"
              id="last_name"
              autoComplete="family-name"
              value={formData.last_name}
              onChange={(e) =>
                setFormData({ ...formData, last_name: e.target.value })
              }
              disabled={saving}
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
            required
            value={formData.email}
            onChange={(e) =>
              setFormData({ ...formData, email: e.target.value })
            }
            disabled={saving}
            label={t("emailAddress")}
            className={accountAuthInputClassName}
            labelClassName={accountAuthLabelClassName}
            leadingIcon={<Mail aria-hidden="true" className="h-4 w-4" />}
          />

          {emailChanged && (
            <PasswordField
              id="current_password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (passwordError) setPasswordError(null);
              }}
              disabled={saving}
              placeholder="••••••••"
              label={t("currentPassword")}
              description={passwordError ? undefined : t("currentPasswordHelp")}
              error={passwordError}
            />
          )}

          {confirmEmail && !emailChanged && (
            <AccountMessage role="status">
              <Mail aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="space-y-2">
                <p>{tc("changed")}</p>
                <ResendConfirmation first />
              </div>
            </AccountMessage>
          )}

          <CustomFields
            form={customFieldsForm}
            country={country}
            disabled={saving}
          />

          <div className="flex justify-end border-t border-border pt-5">
            <Button type="submit" disabled={saving || !isDirty}>
              {saving ? t("saving") : t("saveChanges")}
            </Button>
          </div>
        </form>
      </AccountSurface>

      <AccountSurface className="h-fit xl:col-span-2">
        <AccountSectionHeader title={t("accountInformation")} />
        <dl className="mt-6">
          <ProfileFact
            icon={<User aria-hidden="true" className="h-4 w-4" />}
            label={ta("name")}
            value={name || <AccountPill>{ta("notProvided")}</AccountPill>}
          />
          <ProfileFact
            icon={<Mail aria-hidden="true" className="h-4 w-4" />}
            label={t("email")}
            value={user.email}
          />
          <ProfileFact
            icon={<Hash aria-hidden="true" className="h-4 w-4" />}
            label={t("accountId")}
            value={user.id}
          />
        </dl>
      </AccountSurface>
    </div>
  );
}

function ProfileFact({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex gap-4 border-b border-border py-5 first:pt-0 last:border-b-0 last:pb-0">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border border-border text-muted-foreground">
        {icon}
      </div>
      <div className="min-w-0">
        <dt className="text-[0.8125rem] leading-4 font-normal uppercase text-muted-foreground">
          {label}
        </dt>
        <dd className="mt-2 text-body font-light text-foreground break-words">
          {value}
        </dd>
      </div>
    </div>
  );
}

// Uses key prop to reset form when user changes
export function ProfileContent({ country, customFields }: ProfileContentProps) {
  const t = useTranslations("profile");
  const { user, refreshUser } = useAuth();

  if (!user) {
    return (
      <AccountSurface className="text-center">
        <p className="text-body font-light text-muted-foreground">
          {t("loadingProfile")}
        </p>
      </AccountSurface>
    );
  }

  // Signing in as someone else in another tab changes the user here, but not
  // the fields the server rendered: those would show the last customer's.
  const isOtherCustomers =
    customFields.customerId !== undefined &&
    customFields.customerId !== user.id;

  // Use key={user.id} to reset the form component when user changes
  return (
    <ProfileForm
      key={user.id}
      user={user}
      refreshUser={refreshUser}
      country={country}
      customFields={isOtherCustomers ? UNREAD_FIELDS : customFields}
    />
  );
}
