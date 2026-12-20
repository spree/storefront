import { connection } from "next/server";
import { getTranslations } from "next-intl/server";
import { AddressManagement } from "@/components/addresses/AddressManagement";
import type { User } from "@/contexts/AuthContext";
import { routeParams } from "@/i18n/route-params";
import { getAddresses } from "@/lib/data/addresses";
import { getCustomer } from "@/lib/data/customer";
import { getMarketCountries, resolveMarket } from "@/lib/data/markets";

interface AddressesPageProps {
  params: Promise<{ country: string; locale: string }>;
}

export default async function AddressesPage({ params }: AddressesPageProps) {
  await connection();
  const { country: urlCountry, locale } = routeParams(await params);
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "account",
  });
  const [addressResponse, market, customer] = await Promise.all([
    getAddresses(),
    resolveMarket(urlCountry).catch(() => null),
    getCustomer().catch(() => null),
  ]);

  const countriesResponse = market
    ? await getMarketCountries(market.id).catch(() => ({ data: [] }))
    : { data: [] };

  const addresses = addressResponse.data;
  const countries = countriesResponse.data;
  const user: User | undefined = customer
    ? {
        id: customer.id,
        email: customer.email,
        first_name: customer.first_name,
        last_name: customer.last_name,
      }
    : undefined;

  return (
    <AddressManagement
      initialAddresses={addresses}
      countries={countries}
      user={user}
      labels={{
        title: t("addresses"),
        description: t("addressesDescription"),
        emptyTitle: t("noAddresses"),
        emptyDescription: t("noAddressesDescription"),
      }}
    />
  );
}
