import type { CompanyRole } from "@spree/sdk";
import { effectiveKeys } from "./permissions";

/** A role's name as people read it. Spree's own come in lower case. */
export function roleLabel(role: Pick<CompanyRole, "name">): string {
  return role.name.charAt(0).toUpperCase() + role.name.slice(1);
}

/** What a role allows, from the most to the least serious. */
function reach({ permissions }: CompanyRole): number[] {
  return [
    // Whoever manages members decides what everyone else may do.
    permissions.includes("write_company_members") ? 1 : 0,
    permissions.filter((key) => key.startsWith("write_")).length,
    effectiveKeys(permissions).size,
  ];
}

/**
 * The role an invitation form starts on: the one that allows the least, so
 * nobody is given more than was meant by leaving the field alone.
 */
export function leastPrivilegedRole(
  roles: CompanyRole[],
): CompanyRole | undefined {
  return roles.toSorted((a, b) => {
    const other = reach(b);
    const differences = reach(a).map((value, index) => value - other[index]);
    return differences.find((difference) => difference !== 0) ?? 0;
  })[0];
}
