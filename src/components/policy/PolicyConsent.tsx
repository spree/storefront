"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Checkbox } from "@/components/ui/checkbox";
import { CONSENT_POLICIES } from "@/lib/constants/policies";
import { cn } from "@/lib/utils";
import { extractBasePath } from "@/lib/utils/path";

interface PolicyConsentProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  error?: boolean;
}

export function PolicyConsent({
  id = "policy-consent",
  checked,
  onCheckedChange,
  error,
}: PolicyConsentProps) {
  const pathname = usePathname();
  const basePath = extractBasePath(pathname);
  const t = useTranslations("checkout");
  const tp = useTranslations("policies");
  return (
    <div className="grid grid-cols-[auto_1fr] gap-3 text-xs leading-6 text-foreground">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        aria-invalid={error ? true : undefined}
        className={cn("mt-0.5", error && "border-destructive")}
      />
      <label
        htmlFor={id}
        className={cn(
          "cursor-pointer",
          error ? "text-destructive" : "text-foreground",
        )}
      >
        {t("iAgreeToThe")}{" "}
        {CONSENT_POLICIES.map((policy, index) => (
          <span key={policy.slug}>
            {index > 0 &&
              index < CONSENT_POLICIES.length - 1 &&
              t("policySeparatorComma")}
            {index > 0 &&
              index === CONSENT_POLICIES.length - 1 &&
              t("policySeparatorAnd")}
            <Link
              href={`${basePath}/policies/${policy.slug}`}
              target="_blank"
              className={cn(
                "underline underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                error
                  ? "decoration-destructive/50 hover:decoration-destructive"
                  : "decoration-border hover:decoration-foreground",
              )}
            >
              {tp(policy.nameKey)}
            </Link>
          </span>
        ))}
      </label>
    </div>
  );
}
