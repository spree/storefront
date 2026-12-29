import type { LocaleCode } from "@spree/sdk";
import { getTranslations } from "next-intl/server";
import { AccountSurface } from "@/components/account/AccountUi";
import { Mail } from "@/components/ui/icons";
import { ResendConfirmation } from "./ResendConfirmation";

/**
 * Points whoever registered a company to the email that may hold it back.
 * Spree doesn't say whether one was sent, so the words leave that open.
 */
export async function ConfirmEmailNotice({
  email,
  locale,
}: {
  email: string;
  locale: LocaleCode;
}) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "emailConfirmation",
  });

  return (
    <AccountSurface className="flex gap-4">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-muted text-foreground">
        <Mail aria-hidden="true" className="h-4 w-4" />
      </span>
      <div className="min-w-0 max-w-2xl flex-1 space-y-3 text-body font-light text-muted-foreground">
        <h2 className="text-xl font-light tracking-tight text-foreground">
          {t("inboxTitle")}
        </h2>
        <p className="break-words">{t("inboxDescription", { email })}</p>
        <ResendConfirmation />
      </div>
    </AccountSurface>
  );
}
