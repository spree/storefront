"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { leaveCompany } from "@/lib/data/companies";
import { ConfirmButton } from "./ConfirmButton";
import { useCompanyAction } from "./useCompanyAction";

interface LeaveCompanyProps {
  companyId: string;
  companyName: string;
  membershipId: string;
  basePath: string;
}

/** Ends the customer's own membership, which any member may do. */
export function LeaveCompany({
  companyId,
  companyName,
  membershipId,
  basePath,
}: LeaveCompanyProps) {
  const t = useTranslations("company");
  const router = useRouter();
  const { pending, run } = useCompanyAction();

  return (
    <ConfirmButton
      title={t("leaveTitle", { company: companyName })}
      description={t("leaveDescription")}
      confirmLabel={t("leave")}
      disabled={pending}
      onConfirm={() =>
        run(() => leaveCompany(companyId, membershipId), {
          onSuccess: () => {
            toast.success(t("left", { company: companyName }));
            router.replace(`${basePath}/account`);
            // The account's menu may no longer have a company to show.
            router.refresh();
          },
        })
      }
    >
      {pending ? t("leaving") : t("leave")}
    </ConfirmButton>
  );
}
