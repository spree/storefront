import type { Metadata } from "next";

// The page's address carries a token that works until it is used, so it is
// never passed on as a referrer, and no search engine keeps it.
export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function ConfirmEmailLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
