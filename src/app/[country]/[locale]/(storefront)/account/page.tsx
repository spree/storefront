import { getCompanyEntry } from "@/lib/data/companies";
import { isSignInRequired } from "@/lib/data/storefront-access";
import { AccountPageContent } from "./AccountPageContent";

export default async function AccountPage() {
  const signInRequired = await isSignInRequired();

  // Not awaited: the page shows at once, and its company entries follow.
  return (
    <AccountPageContent
      companyEntry={getCompanyEntry()}
      signInRequired={signInRequired}
    />
  );
}
