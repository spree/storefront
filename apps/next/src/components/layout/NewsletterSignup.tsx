"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState, useTransition } from "react";
import { ArrowRight } from "@/components/ui/icons";
import { subscribeToNewsletter } from "@/lib/data/newsletter";

type Feedback = { tone: "error" | "success"; text: string };

const feedbackToneClass = {
  error: "text-destructive",
  success: "text-foreground",
} satisfies Record<Feedback["tone"], string>;

/** The footer's email signup, subscribing through the Store API. */
export function NewsletterSignup() {
  const t = useTranslations("newsletter");
  const [email, setEmail] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFeedback({ tone: "error", text: t("invalidEmail") });
      return;
    }
    startTransition(async () => {
      const result = await subscribeToNewsletter(email);
      if (result.success) {
        setEmail("");
        setFeedback({ tone: "success", text: t("success") });
      } else {
        setFeedback({
          tone: "error",
          text:
            result.error === "invalid_email" ? t("invalidEmail") : t("failed"),
        });
      }
    });
  };

  return (
    <form className="mt-6" onSubmit={handleSubmit} noValidate>
      <div
        data-disabled={isPending}
        className="flex overflow-hidden rounded-none border border-input bg-background text-foreground transition-colors data-[disabled=false]:hover:not-focus-within:border-foreground/40 data-[disabled=false]:focus-within:border-foreground motion-reduce:transition-none"
      >
        <label className="sr-only" htmlFor="footer-newsletter-email">
          {t("emailLabel")}
        </label>
        <input
          id="footer-newsletter-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value);
            if (feedback?.tone === "error") setFeedback(null);
          }}
          disabled={isPending}
          aria-invalid={feedback?.tone === "error" || undefined}
          aria-describedby="footer-newsletter-feedback"
          placeholder={t("emailLabel")}
          className="h-12 min-w-0 flex-1 rounded-none bg-background px-4 text-body font-light text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:text-muted-foreground"
        />
        <button
          type="submit"
          aria-label={t("submit")}
          disabled={isPending}
          className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-none bg-primary text-primary-foreground transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ArrowRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div aria-live="polite" className="mt-3 min-h-5 text-sm font-light">
        <p
          id="footer-newsletter-feedback"
          className={
            isPending || !feedback
              ? "text-muted-foreground"
              : feedbackToneClass[feedback.tone]
          }
        >
          {isPending ? t("subscribing") : feedback?.text}
        </p>
      </div>
    </form>
  );
}
