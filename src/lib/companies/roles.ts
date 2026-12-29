import type { CompanyRole } from "@spree/sdk";
import { effectiveKeys } from "./permissions";

/** A role's name as people read it. Spree's own come in lower case. */
export function roleLabel(role: Pick<CompanyRole, "name">): string {
  return role.name.charAt(0).toUpperCase() + role.name.slice(1);
}

/**
 * The role an invitation form starts on: the one that allows the least, so
 * nobody is given more than was meant by leaving the field alone.
 */
export function leastPrivilegedRole(
  roles: CompanyRole[],
): CompanyRole | undefined {
  return roles.toSorted(
    (a, b) =>
      effectiveKeys(a.permissions).size - effectiveKeys(b.permissions).size,
  )[0];
}
