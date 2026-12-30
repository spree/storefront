"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import {
  type EmailConfirmationResult,
  requestEmailConfirmation,
} from "@/lib/data/email-confirmation";

/**
 * Asks for a confirmation email, for the signed-in customer unless told whose.
 * Spree never says whether it sent one, so neither does this.
 */
export function ResendConfirmation({
  email: address,
  first = false,
}: {
  /** Someone who can't sign in until they confirm it. */
  email?: string;
  /** No link has gone to this address yet, as after changing it. */
  first?: boolean;
}) {
  const t = useTranslations("emailConfirmation");
  const { user } = useAuth();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<EmailConfirmationResult | null>(null);
  const email = address ?? user?.email;
  if (!email) return null;

  const send = () => {
    setResult(null);
    startTransition(async () => {
      setResult(
        await requestEmailConfirmation(email).catch(
          () => ({ success: false, reason: "error" }) as const,
        ),
      );
    });
  };

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="secondary"
        disabled={pending}
        onClick={send}
      >
        {pending ? t("sending") : first ? t("send") : t("resend")}
      </Button>
      {/* Always there, so a screen reader hears the answer arrive. */}
      <div role="status" className="text-sm font-light text-foreground">
        {result && <ResendAnswer result={result} email={email} />}
      </div>
    </div>
  );
}

/** What came of asking for the link, in words that stay true if none was sent. */
export function ResendAnswer({
  result,
  email,
}: {
  result: EmailConfirmationResult;
  email: string;
}) {
  const t = useTranslations("emailConfirmation");
  if (result.success) return t("requested", { email });
  return result.reason === "too_many"
    ? t("tooMany", { minutes: result.retryAfterMinutes ?? 1 })
    : t("failed");
}
