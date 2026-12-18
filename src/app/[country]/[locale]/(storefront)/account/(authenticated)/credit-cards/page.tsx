import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountEmptyState,
  AccountMessage,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { CreditCardList } from "@/components/account/CreditCardList";
import { CreditCard, Lock } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import { getCreditCards } from "@/lib/data/credit-cards";

interface CreditCardsPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default async function CreditCardsPage({
  params,
}: CreditCardsPageProps) {
  await connection();
  const { locale } = routeParams(await params);
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "creditCards",
  });
  const ta = await getTranslations({
    locale: locale as Locale,
    namespace: "account",
  });
  const response = await getCreditCards();
  const cards = response.data;

  return (
    <div className="space-y-6">
      <AccountSurface>
        <AccountSectionHeader
          as="h1"
          title={t("paymentMethods")}
          description={ta("paymentMethodsDescription")}
        />
      </AccountSurface>

      {cards.length === 0 ? (
        <AccountEmptyState
          icon={<CreditCard aria-hidden="true" className="h-5 w-5" />}
          title={t("noCards")}
          description={t("noCardsDescription")}
        />
      ) : (
        <CreditCardList initialCards={cards} />
      )}

      <AccountMessage>
        <Lock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <p>{t("secureInfo")}</p>
      </AccountMessage>
    </div>
  );
}
