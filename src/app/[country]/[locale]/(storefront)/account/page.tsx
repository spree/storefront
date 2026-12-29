import { belongsToCompany } from "@/lib/data/companies";
import { AccountPageContent } from "./AccountPageContent";

export default function AccountPage() {
  // Not awaited: the page shows at once, and its company entries follow.
  return <AccountPageContent companyMember={belongsToCompany()} />;
}
