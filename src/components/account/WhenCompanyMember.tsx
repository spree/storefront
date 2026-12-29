"use client";

import { type ReactNode, use } from "react";

/**
 * Shows its children to customers who belong to a company. Suspends until that
 * is known, so give it a `Suspense` boundary of its own.
 */
export function WhenCompanyMember({
  companyMember,
  children,
}: {
  companyMember: Promise<boolean>;
  children: ReactNode;
}) {
  return use(companyMember) ? children : null;
}
