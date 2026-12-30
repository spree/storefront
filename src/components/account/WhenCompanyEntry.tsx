"use client";

import { type ReactNode, use } from "react";
import type { CompanyEntry } from "@/lib/data/companies";

/**
 * Shows its children to customers the account treats as `is`: members of a
 * company, or those it offers to register one. Suspends until that is known,
 * so give it a `Suspense` boundary of its own.
 */
export function WhenCompanyEntry({
  companyEntry,
  is,
  children,
}: {
  companyEntry: Promise<CompanyEntry>;
  is: NonNullable<CompanyEntry>;
  children: ReactNode;
}) {
  return use(companyEntry) === is ? children : null;
}
