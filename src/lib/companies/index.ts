// What a customer may see and do for the companies they buy for, decided from
// what the Store API returned. Pure functions with no React or Next.js, so any
// page, and a browser agent's tools, ask the same questions the same way.

export {
  BUYING_CHOICE,
  type Buyer,
  type BuyingChoices,
  type BuyingCompany,
  buyingChoices,
  buyingForView,
  buyingNote,
  cartBuyer,
  companyToRemember,
  isBuyingRefusal,
  isCompanyNote,
  MEMBER_WITHOUT_CHOICE,
  NO_BUYING_CHOICE,
} from "./buying-for";
export type { CompanyDetails } from "./details";
export {
  EMAIL_CONFIRMATION_PATH,
  EMAIL_CONFIRMATION_REQUIRED,
  type EmailConfirmationProblem,
  emailConfirmationProblem,
} from "./email-confirmation";
export {
  COMPANY_INVITATION_PATH,
  type InvitationProblem,
  type InvitationStep,
  invitationProblem,
  invitationStep,
} from "./invitations";
export {
  type CompanyPermission,
  can,
  canEditCompanyAddress,
  companyOrdersScope,
  type MemberActions,
  memberActions,
} from "./permissions";
export { type HiddenPriceReason, hiddenPriceReason } from "./pricing";
export { type CompanyRefusal, companyRefusal } from "./refusals";
export { leastPrivilegedRole, roleLabel } from "./roles";
export {
  BUSINESS_REGISTRATION_PATH,
  COMPANY_REGISTRATION_PATH,
  type CompanySection,
  type CompanyTreeItem,
  companyEntryPath,
  companyPath,
  companySections,
  companyTree,
} from "./sections";
export {
  blockedCompanyIds,
  buyableCompanies,
  canRegisterCompany,
  type InactiveStatus,
  soleBuyingCompany,
  type TradingBlock,
  tradingBlock,
} from "./standing";
export {
  CERTIFICATE_FILE_TYPES,
  type CertificateState,
  certificateContentType,
  certificateState,
  likelyTaxNumberKind,
  MAX_CERTIFICATE_BYTES,
  type TaxAccess,
  type TaxNumber,
  taxAccess,
  taxOwner,
} from "./tax";
