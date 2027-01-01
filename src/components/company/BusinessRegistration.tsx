"use client";

import type { TaxIdentifierKind } from "@spree/sdk";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  accountAuthInputClassName,
  accountAuthLabelClassName,
  accountInlineLinkClassName,
} from "@/components/account/AccountUi";
import {
  AuthMessage,
  AuthShell,
  AuthSubmitButton,
} from "@/components/account/AuthShell";
import {
  RegistrationConsent,
  RegistrationFields,
} from "@/components/account/RegistrationFields";
import { useRegistrationForm } from "@/components/account/useRegistrationForm";
import { useAuth } from "@/contexts/AuthContext";
import { COMPANY_REGISTRATION_PATH, companyPath } from "@/lib/companies";
import type { ShopperFields } from "@/lib/custom-fields";
import { buildAccountLoginHref } from "@/lib/utils/account-redirect";
import { CompanyBenefits } from "./CompanyBenefits";
import { CompanyFields } from "./CompanyFields";
import { ResendConfirmation } from "./ResendConfirmation";
import { useCompanyForm } from "./useCompanyForm";

interface BusinessRegistrationProps {
  basePath: string;
  /** The country in the URL. */
  country: string;
  /** The customer fields the store asks for. */
  customerFields: ShopperFields;
  /** The company fields the store asks for. */
  companyFields: ShopperFields;
  /** The kinds of tax number to offer. */
  taxNumberKinds: TaxIdentifierKind[];
  /** Whether the browser holds a session, which may have expired. */
  hasSession: boolean;
  /** Shown instead while the store takes no registrations. */
  unavailable: ReactNode;
}

/** Registers a buyer and their company with one form. */
export function BusinessRegistration(props: BusinessRegistrationProps) {
  // Next.js keeps this page, hidden, after the buyer has moved on to their
  // company. The form starts over then: it is done, and holds their password.
  const [visit, startOver] = useReducer((current: number) => current + 1, 0);
  return (
    <BusinessRegistrationForm key={visit} {...props} onFinished={startOver} />
  );
}

function BusinessRegistrationForm({
  basePath,
  country,
  customerFields,
  companyFields,
  taxNumberKinds,
  hasSession,
  unavailable,
  onFinished,
}: BusinessRegistrationProps & {
  /** The buyer has left the page with their company registered. */
  onFinished: () => void;
}) {
  const t = useTranslations("businessRegistration");
  const tr = useTranslations("register");
  const tc = useTranslations("company.register");
  const te = useTranslations("emailConfirmation");
  const router = useRouter();
  const { isAuthenticated, loading } = useAuth();
  const person = useRegistrationForm(customerFields);
  const company = useCompanyForm(companyFields, taxNumberKinds, country);
  // The account and the company exist, and the store wants the email confirmed
  // before the first sign-in.
  const [inbox, setInbox] = useState<{ email: string; company: string }>();
  // From the first press on, what the server says about the visitor is about
  // the account this form created, and must not take the form away.
  const [underWay, setUnderWay] = useState(false);
  const [registered, setRegistered] = useState(false);

  // Someone sent to their inbox had no session, so one means they signed in.
  const customer = isAuthenticated && (!underWay || inbox);
  useEffect(() => {
    if (customer) router.replace(`${basePath}${COMPANY_REGISTRATION_PATH}`);
  }, [customer, router, basePath]);

  useEffect(() => {
    if (registered) return onFinished;
  }, [registered, onFinished]);

  // Effects stop while Next.js hides the page, so the one above misses a
  // buyer who left before the answer came.
  const shownRef = useRef(false);
  useEffect(() => {
    shownRef.current = true;
    return () => {
      shownRef.current = false;
    };
  }, []);

  // What replaces the form is much shorter, and the form was scrolled to its
  // end by then.
  const noticeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!inbox) return;
    window.scrollTo({ top: 0 });
    noticeRef.current?.focus({ preventScroll: true });
  }, [inbox]);

  const error = person.error ?? company.error;

  // The message stands above a form longer than most screens, whose button is
  // at the end. The policy box brings itself into view.
  const errorRef = useRef<HTMLDivElement>(null);
  // Counted, because the same message can come of the next press too.
  const [presses, setPresses] = useState(0);
  const { policyError } = person;
  useEffect(() => {
    if (presses > 0 && error && !policyError) {
      errorRef.current?.scrollIntoView({ block: "center" });
    }
  }, [presses, error, policyError]);

  if (customer || (!underWay && hasSession && loading)) {
    return <div className="min-h-screen" />;
  }
  if (!underWay && unavailable) return unavailable;

  const loginHref = buildAccountLoginHref(
    basePath,
    `${basePath}${COMPANY_REGISTRATION_PATH}`,
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setPresses((current) => current + 1);
    const params = person.collect();
    const details = params && company.collect();
    if (!details) return;

    setUnderWay(true);
    const result = await person.submit(params, undefined, details);
    if (!result?.success) {
      if (result?.companyErrors) {
        company.refuse(result.companyErrors);
      }
      setUnderWay(false);
    } else if (result.confirmEmail) {
      setInbox({ email: params.email, company: details.name });
    } else {
      if (shownRef.current) setRegistered(true);
      else onFinished();
      router.push(
        result.company
          ? companyPath(basePath, result.company.id)
          : `${basePath}${COMPANY_REGISTRATION_PATH}`,
      );
    }
  };

  if (inbox) {
    return (
      <AuthShell
        title={te("inboxTitle")}
        description={
          <div
            ref={noticeRef}
            tabIndex={-1}
            className="space-y-3 break-words outline-none"
          >
            <p>{t("inbox", inbox)}</p>
          </div>
        }
        footer={
          <Link href={loginHref} className={accountInlineLinkClassName}>
            {te("signIn")}
          </Link>
        }
      >
        <div className="text-center">
          <ResendConfirmation email={inbox.email} />
        </div>
      </AuthShell>
    );
  }

  const busy = underWay;

  return (
    <AuthShell
      title={tc("title")}
      description={t("description")}
      supportingContent={
        <p>
          {tr("alreadyHaveAccount")}{" "}
          <Link href={loginHref} className={accountInlineLinkClassName}>
            {tr("signIn")}
          </Link>
        </p>
      }
    >
      {/* `post`: sent before the page is ready, a form would otherwise put
          what was typed in the address. */}
      <form method="post" onSubmit={handleSubmit} className="space-y-10">
        {error && (
          <div ref={errorRef}>
            <AuthMessage tone="error">
              {error}
              {person.emailRefused && (
                <p className="mt-2">
                  {t("emailRefused")}{" "}
                  <Link href={loginHref} className={accountInlineLinkClassName}>
                    {tr("signIn")}
                  </Link>
                </p>
              )}
            </AuthMessage>
          </div>
        )}
        <CompanyBenefits />
        <FormSection title={t("personTitle")}>
          <RegistrationFields form={person} country={country} disabled={busy} />
        </FormSection>
        <FormSection title={t("companyTitle")}>
          <CompanyFields
            form={company}
            country={country}
            disabled={busy}
            className={accountAuthInputClassName}
            labelClassName={accountAuthLabelClassName}
          />
        </FormSection>
        <div className="space-y-5">
          <RegistrationConsent form={person} />
          <AuthSubmitButton disabled={busy}>
            {busy ? tr("creatingAccount") : t("submit")}
          </AuthSubmitButton>
        </div>
      </form>
    </AuthShell>
  );
}

function FormSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-5">
      <h2 className="text-xl font-light tracking-tight text-foreground">
        {title}
      </h2>
      {children}
    </section>
  );
}
