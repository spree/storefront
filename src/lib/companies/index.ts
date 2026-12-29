// What a customer may see and do for the companies they buy for, decided from
// what the Store API returned. Pure functions with no React or Next.js, so any
// page, and a browser agent's tools, ask the same questions the same way.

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
export { type CompanyRefusal, companyRefusal } from "./refusals";
export { leastPrivilegedRole, roleLabel } from "./roles";
export {
  type CompanySection,
  type CompanyTreeItem,
  companyPath,
  companySections,
  companyTree,
} from "./sections";
