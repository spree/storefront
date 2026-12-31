import { cache } from "react";
import {
  BUYING_CHOICE,
  type BuyingChoices,
  buyableCompanies,
  buyingForView,
  buyingNote,
  cartBuyer,
  isCompanyNote,
} from "@/lib/companies";
import { getBuyingCompany, getBuyingNote } from "@/lib/spree";
import { getBuyingChoices } from "./buying-for";
import { getActableCompanies } from "./companies";

/** What the header and the mobile menu say about whom the customer buys for. */
export type BuyingOffer =
  | { kind: "name"; name: string }
  | {
      kind: "choice";
      choices: BuyingChoices;
      /** The company the page is rendered for. */
      companyId: string | null;
      /** The note names an only company, which is no longer the only one. */
      outdated: boolean;
    };

/**
 * Whom the customer buys for while they browse, or null for a guest and for
 * someone who buys only for themselves. The note from sign-in tells those
 * apart without a request. A buyer with one company costs one request, which
 * gives its name and standing as they are now; a choice costs three.
 *
 * Read once for the header and the mobile menu, which both show it.
 */
export const getBuyingOffer = cache(async (): Promise<BuyingOffer | null> => {
  const [note, held] = await Promise.all([getBuyingNote(), getBuyingCompany()]);
  const only = isCompanyNote(note) ? note : null;
  if (!only && note !== BUYING_CHOICE) return null;

  // A remembered company means the cart is for another one than the only one.
  if (only && !held) {
    const companies = await getActableCompanies();
    if (!companies.success) return null;
    const buyable = buyableCompanies(companies.data);
    if (buyable.length === 0) return null;
    if (buyable.length === 1 && buyable[0].id === only) {
      return { kind: "name", name: buyable[0].name };
    }
    // They can buy for others by now, so all of the choices are read.
  }

  const choices = await getBuyingChoices();
  if (!choices) return null;
  const buyer = cartBuyer({ company_id: held?.id ?? null }, choices);
  const view = buyingForView(buyer, choices);
  if (!view) return null;
  // A cart that names the company noted before is not in the cookie, so with an
  // outdated note only the picker, which has the cart, knows who it is for.
  const outdated = only !== null && buyingNote(choices) !== only;
  if (view === "name" && !outdated) {
    return { kind: "name", name: choices.companies[0].name };
  }
  return {
    kind: "choice",
    choices,
    companyId: held && !held.refused ? held.id : null,
    outdated,
  };
});
