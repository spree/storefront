import type { Cart, Company, CompanyMembership } from "@spree/sdk";
import { companyTree } from "./sections";
import { buyableCompanies } from "./standing";

/** Who a customer may choose to buy for, as the pages show it. */
export interface BuyingChoices {
  /** The companies they can buy for now, parents before their divisions. */
  companies: { id: string; name: string; depth: number }[];
  /**
   * The company Spree prices a cart for while the cart names none: the only
   * one the customer is a member of and can buy for. They can't buy for
   * themselves then, because Spree has no way to say so.
   */
  impliedCompanyId: string | null;
  /** Whether they may buy for themselves, which is a cart without a company. */
  personal: boolean;
}

/**
 * Works out the choices from the companies the customer may act for and their
 * own memberships.
 *
 * `companyRequired` is a store that sells only to companies. Someone with no
 * company to buy for keeps the personal choice even there: a cart that names a
 * company they lost has to let go of it, and checkout then says how to get one.
 */
export function buyingChoices(
  {
    companies,
    memberships,
  }: {
    companies: Company[];
    memberships: Pick<CompanyMembership, "company_id">[];
  },
  { companyRequired }: { companyRequired: boolean },
): BuyingChoices {
  const buyable = buyableCompanies(companies);
  const memberOf = new Set(memberships.map(({ company_id }) => company_id));
  const direct = buyable.filter(({ id }) => memberOf.has(id));
  const impliedCompanyId = direct.length === 1 ? direct[0].id : null;

  return {
    companies: companyTree(buyable).map(({ company: { id, name }, depth }) => ({
      id,
      name,
      depth,
    })),
    impliedCompanyId,
    personal:
      impliedCompanyId === null && (!companyRequired || buyable.length === 0),
  };
}

/**
 * Who a cart is for.
 *
 * - `company`: `companyId`, named by the cart or implied.
 * - `personal`: the customer themselves.
 * - `undecided`: nobody yet, and the store needs a company.
 * - `lost`: the cart names a company they can no longer buy for.
 */
export type Buyer =
  | { kind: "company"; companyId: string }
  | { kind: "personal" }
  | { kind: "undecided" }
  | { kind: "lost" };

export function cartBuyer(
  cart: Pick<Cart, "company_id">,
  choices: BuyingChoices,
): Buyer {
  const companyId = cart.company_id ?? choices.impliedCompanyId;
  if (companyId) {
    return choices.companies.some(({ id }) => id === companyId)
      ? { kind: "company", companyId }
      : { kind: "lost" };
  }
  return { kind: choices.personal ? "personal" : "undecided" };
}

/**
 * What to show about who a cart is for: a `choice`, the `name` of the only
 * company there is, or nothing to a customer who only buys for themselves.
 */
export function buyingForView(
  buyer: Buyer,
  choices: BuyingChoices,
): "choice" | "name" | null {
  if (buyer.kind === "lost" || buyer.kind === "undecided") return "choice";
  if (choices.companies.length === 0) return null;
  const count = choices.companies.length + (choices.personal ? 1 : 0);
  return count > 1 ? "choice" : "name";
}

/** Codes of a request refused for the company it named. */
const BUYING_REFUSALS = ["company_not_permitted", "company_not_active"];

/**
 * Whether Spree refused to answer for the company a request named: the
 * customer can't buy for it, or no longer can.
 */
export function isBuyingRefusal(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "code" in error &&
    BUYING_REFUSALS.includes(String(error.code))
  );
}

/**
 * What is worth remembering of the choices between two visits:
 *
 * - `choice`: there is something to choose, so the header offers it.
 * - a company's id: the only one, which Spree implies without being told. The
 *   header shows its name.
 * - `none`: they buy only for themselves, and the header shows nothing.
 */
export function buyingNote(choices: BuyingChoices): string {
  const count = choices.companies.length + (choices.personal ? 1 : 0);
  if (choices.companies.length > 0 && count > 1) return BUYING_CHOICE;
  return choices.impliedCompanyId ?? NO_BUYING_CHOICE;
}

export const BUYING_CHOICE = "choice";
export const NO_BUYING_CHOICE = "none";
/**
 * Stands for `none` with someone in a company who can't buy for any. Unlike
 * someone in none, they are looked at again: a new role can let them.
 */
export const MEMBER_WITHOUT_CHOICE = "member";

/** Whether a note is the id of the only company the customer can buy for. */
export function isCompanyNote(note: string | undefined): note is string {
  return (
    !!note &&
    ![BUYING_CHOICE, NO_BUYING_CHOICE, MEMBER_WITHOUT_CHOICE].includes(note)
  );
}

/** The company the storefront is browsed for, as the browser remembers it. */
export interface BuyingCompany {
  id: string;
  /** Spree refused it, and the customer was told. It is no longer sent. */
  refused: boolean;
}

/**
 * The company to remember once the cart is known, which always comes first. A
 * company Spree implies anyway is not remembered, so its buyers keep sharing
 * what is cached for them. Returns `held` itself when nothing changes.
 */
export function companyToRemember(
  cart: Pick<Cart, "company_id"> | null,
  held: BuyingCompany | null,
  note: string | undefined,
): BuyingCompany | null {
  if (!cart) return held?.refused ? null : held;
  const id = cart.company_id;
  if (!id || id === note) return null;
  return held?.id === id ? held : { id, refused: false };
}
