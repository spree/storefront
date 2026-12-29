import type { Metadata } from "next";

// The page's address carries the invitation's token, so it is never passed on
// as a referrer, and no search engine keeps it.
export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function CompanyInvitationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
