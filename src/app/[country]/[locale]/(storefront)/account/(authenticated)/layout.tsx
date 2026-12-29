import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AccountShellLoading } from "@/components/account/AccountSectionLoading";
import { AuthenticatedAccountShell } from "@/components/account/AuthenticatedAccountShell";
import { REQUEST_PATHNAME_HEADER, REQUEST_SEARCH_HEADER } from "@/i18n/routing";
import { belongsToCompany } from "@/lib/data/companies";
import { getAccessToken, getRefreshToken } from "@/lib/spree";
import {
  buildAccountLoginHref,
  resolveAccountRedirect,
} from "@/lib/utils/account-redirect";

interface AuthenticatedAccountLayoutProps {
  children: React.ReactNode;
  params: Promise<{ country: string; locale: string }>;
}

export default function AuthenticatedAccountLayout(
  props: AuthenticatedAccountLayoutProps,
) {
  // The fallback is the account page's shape, not nothing: an empty main
  // would pull the footer up into view until the session is read, and the
  // page would then push it back down.
  return (
    <Suspense fallback={<AccountShellLoading />}>
      <AuthenticatedAccountLayoutContent {...props} />
    </Suspense>
  );
}

export async function AuthenticatedAccountLayoutContent({
  children,
  params,
}: AuthenticatedAccountLayoutProps) {
  const [{ country, locale }, requestHeaders, accessToken, refreshToken] =
    await Promise.all([params, headers(), getAccessToken(), getRefreshToken()]);

  const basePath = `/${country}/${locale}`;
  const pathname = requestHeaders.get(REQUEST_PATHNAME_HEADER);
  const search = requestHeaders.get(REQUEST_SEARCH_HEADER);
  const requestedPath = `${pathname ?? ""}${search?.startsWith("?") ? search : ""}`;
  const returnTo = resolveAccountRedirect(requestedPath, basePath);
  const loginHref = buildAccountLoginHref(basePath, returnTo);

  // A refresh token is also a recoverable session credential. Let the client
  // session action rotate it in a cookie-writable context before deciding that
  // the customer is anonymous.
  if (!accessToken && !refreshToken) redirect(loginHref);

  return (
    <AuthenticatedAccountShell
      loginHref={loginHref}
      companyMember={belongsToCompany()}
    >
      {children}
    </AuthenticatedAccountShell>
  );
}
