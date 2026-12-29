"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Loader2 } from "@/components/ui/icons";

interface CustomFieldsUnavailableProps {
  message: string;
  errors?: string[];
  onRetry: () => Promise<void>;
}

/** Says that a form's custom fields could not be read, and offers to try again. */
export function CustomFieldsUnavailable({
  message,
  errors,
  onRetry,
}: CustomFieldsUnavailableProps): ReactNode {
  const t = useTranslations("customFields");
  const [retrying, startRetry] = useTransition();

  return (
    <div
      role="alert"
      className="border border-destructive bg-muted px-4 py-3 text-body font-light text-destructive"
    >
      <p>{message}</p>
      {errors?.map((error, index) => (
        <p key={index}>{error}</p>
      ))}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="mt-3"
        disabled={retrying}
        onClick={() => startRetry(onRetry)}
      >
        {retrying && <Loader2 className="h-3 w-3 animate-spin" />}
        {t("tryAgain")}
      </Button>
    </div>
  );
}
