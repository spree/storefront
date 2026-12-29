"use client";

import type { Address, Company, Country } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { AddressManagement } from "@/components/addresses/AddressManagement";
import { can, canEditCompanyAddress } from "@/lib/companies";
import {
  type CompanyWrite,
  createCompanyAddress,
  deleteCompanyAddress,
  updateCompanyAddress,
} from "@/lib/data/companies";
import { useCompanyRefusalMessage } from "./useCompanyAction";

interface CompanyAddressesProps {
  company: Company;
  addresses: Address[];
  countries: Country[];
}

/** A company's address book, changed only where the customer's role allows. */
export function CompanyAddresses({
  company,
  addresses,
  countries,
}: CompanyAddressesProps) {
  const t = useTranslations("company");
  const refusalMessage = useCompanyRefusalMessage();
  const canAdd = can(company, "write_company_addresses");

  const accepted = <T,>(result: CompanyWrite<T>): T => {
    if (!result.success) throw new Error(refusalMessage(result));
    return result.data;
  };

  return (
    <AddressManagement
      initialAddresses={addresses}
      countries={countries}
      labels={{
        title: t("addressBook"),
        description: canAdd
          ? t("addressBookDescription", { company: company.name })
          : t("addressBookReadOnly", { company: company.name }),
        emptyTitle: t("noAddresses"),
        emptyDescription: canAdd
          ? t("noAddressesDescription")
          : t("noAddressesReadOnly"),
      }}
      actions={{
        create: async (address) =>
          accepted(await createCompanyAddress(company.id, address)),
        update: async (id, address) =>
          accepted(await updateCompanyAddress(company.id, id, address)),
        remove: async (id) =>
          accepted(await deleteCompanyAddress(company.id, id)),
      }}
      canAdd={canAdd}
      canEdit={(address) => canEditCompanyAddress(company, address)}
      addressNote={(address) =>
        address.owner && address.owner.id !== company.id && address.owner.name
          ? t("inheritedAddress", { company: address.owner.name })
          : null
      }
    />
  );
}
