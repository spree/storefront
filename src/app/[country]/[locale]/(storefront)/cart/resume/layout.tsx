import type { Metadata } from "next";

// The page's address carries the cart token, so it is never passed on as a
// referrer, and never indexed.
export const metadata: Metadata = {
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default function ResumeAgentCartLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
