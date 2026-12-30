"use client";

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
import {
  COMPANY_REGISTRATION_PATH,
  type CompanyDetails,
  companyPath,
} from "@/lib/companies";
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
  /** Whether the browser holds a session, which may have expired. */
  hasSession: boolean;
  /** Shown instead while the store takes no registrations. */
  unavailable: ReactNode;
}

/**
 * Where the buyer is. Spree creates the account and the company in two
 * requests, and once the first has succeeded only the second is ever sent.
 *
 * - `form`: nothing exists yet.
 * - `company`: they have an account and are signed in; the company is missing.
 * - `inbox`: they have an account, and the store wants the email confirmed
 *   before they can sign in and register the company.
 */
type Step =
  | { name: "form" }
  | { name: "company"; email: string }
  | { name: "inbox"; email: string; company: string; kept: boolean };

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
  const company = useCompanyForm(companyFields);
  const [step, setStep] = useState<Step>({ name: "form" });
  // From the first press on, what the server says about the visitor is about
  // the account this form created, and must not take the form away.
  const [underWay, setUnderWay] = useState(false);
  const [registered, setRegistered] = useState(false);

  // Someone sent to their inbox had no session, so one means they signed in.
  const customer = isAuthenticated && (!underWay || step.name === "inbox");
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
    if (step.name === "form") return;
    window.scrollTo({ top: 0 });
    noticeRef.current?.focus({ preventScroll: true });
  }, [step]);

  const accountExists = step.name === "company";
  const error = (accountExists ? null : person.error) ?? company.error;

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

  const sendCompany = (details: CompanyDetails, email: string) =>
    company.submit(details, {
      onRegistered: ({ id }) => {
        if (shownRef.current) setRegistered(true);
        else onFinished();
        router.push(companyPath(basePath, id));
      },
      onRefused: () =>
        setStep((current) =>
          current.name === "company" ? current : { name: "company", email },
        ),
    });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setPresses((current) => current + 1);
    // Both halves are checked before anything is created, so that what is
    // missing about the company doesn't leave an account without one.
    if (step.name === "company") {
      const details = company.collect();
      if (details) sendCompany(details, step.email);
      return;
    }
    const params = person.collect();
    const details = params && company.collect();
    if (!details) return;

    setUnderWay(true);
    const result = await person.submit(params, undefined, details);
    if (!result) {
      setUnderWay(false);
    } else if (result.confirmEmail) {
      setStep({
        name: "inbox",
        email: params.email,
        company: details.name,
        kept: result.companyKept ?? false,
      });
    } else {
      sendCompany(details, params.email);
    }
  };

  if (step.name === "inbox") {
    return (
      <AuthShell
        title={te("inboxTitle")}
        description={
          <div
            ref={noticeRef}
            tabIndex={-1}
            className="space-y-3 break-words outline-none"
          >
            <p>{t("inbox", { email: step.email, company: step.company })}</p>
            <p>{step.kept ? t("companyKept") : t("companyNotKept")}</p>
          </div>
        }
        footer={
          <Link href={loginHref} className={accountInlineLinkClassName}>
            {te("signIn")}
          </Link>
        }
      >
        <div className="text-center">
          <ResendConfirmation email={step.email} />
        </div>
      </AuthShell>
    );
  }

  const busy =
    registered || company.pending || (underWay && step.name === "form");

  return (
    <AuthShell
      title={accountExists ? t("accountReadyTitle") : tc("title")}
      description={
        accountExists ? (
          <div
            ref={noticeRef}
            tabIndex={-1}
            className="break-words outline-none"
          >
            {t("accountReady", { email: step.email })}
          </div>
        ) : (
          t("description")
        )
      }
      supportingContent={
        !accountExists && (
          <p>
            {tr("alreadyHaveAccount")}{" "}
            <Link href={loginHref} className={accountInlineLinkClassName}>
              {tr("signIn")}
            </Link>
          </p>
        )
      }
      footer={
        accountExists && (
          <Link
            href={`${basePath}/account`}
            className={accountInlineLinkClassName}
          >
            {te("goToAccount")}
          </Link>
        )
      }
    >
      {/* `post`: sent before the page is ready, a form would otherwise put
          what was typed in the address. */}
      <form method="post" onSubmit={handleSubmit} className="space-y-10">
        {error && (
          <div ref={errorRef}>
            <AuthMessage tone="error">
              {error}
              {person.emailRefused && !accountExists && (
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
        {!accountExists && <CompanyBenefits />}
        {!accountExists && (
          <FormSection title={t("personTitle")}>
            <RegistrationFields
              form={person}
              country={country}
              disabled={busy}
            />
          </FormSection>
        )}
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
          {!accountExists && <RegistrationConsent form={person} />}
          <AuthSubmitButton disabled={busy}>
            {person.submitting
              ? tr("creatingAccount")
              : busy
                ? tc("submitting")
                : accountExists
                  ? tc("submit")
                  : t("submit")}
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
