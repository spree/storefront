import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import {
  AccountEmptyState,
  AccountMessage,
  AccountSectionHeader,
  AccountSurface,
} from "@/components/account/AccountUi";
import { GiftCardList } from "@/components/account/GiftCardList";
import { Gift, Info } from "@/components/ui/icons";
import { routeParams } from "@/i18n/route-params";
import { getGiftCards } from "@/lib/data/gift-cards";

interface GiftCardsPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default async function GiftCardsPage({ params }: GiftCardsPageProps) {
  await connection();
  const { locale } = routeParams(await params);
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "giftCards",
  });
  const response = await getGiftCards();
  const cards = response.data;

  return (
    <div className="space-y-6">
      <AccountSurface>
        <AccountSectionHeader
          as="h1"
          title={t("giftCards")}
          description={cards.length > 0 ? t("giftCardsHelpText") : undefined}
        />
      </AccountSurface>

      {cards.length === 0 ? (
        <>
          <AccountEmptyState
            icon={<Gift aria-hidden="true" className="h-5 w-5" />}
            title={t("noGiftCards")}
            description={t("noGiftCardsDescription")}
          />
          <AccountMessage>
            <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{t("giftCardsHelpText")}</p>
          </AccountMessage>
        </>
      ) : (
        <GiftCardList cards={cards} />
      )}
    </div>
  );
}
