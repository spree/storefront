"use client";

import { useTranslations } from "next-intl";
import { type ComponentProps, useState } from "react";
import { Eye, EyeOff, LockKeyhole } from "@/components/ui/icons";
import {
  AccountField,
  accountAuthInputClassName,
  accountAuthLabelClassName,
  accountIconButtonClassName,
} from "./AccountUi";

type PasswordFieldProps = Omit<
  ComponentProps<typeof AccountField>,
  "type" | "leadingIcon" | "trailingSlot"
>;

/** A password input with a lock icon and a show/hide toggle. */
export function PasswordField({
  className,
  labelClassName,
  ...props
}: PasswordFieldProps) {
  const t = useTranslations("account");
  const [visible, setVisible] = useState(false);

  return (
    <AccountField
      {...props}
      type={visible ? "text" : "password"}
      className={className ?? accountAuthInputClassName}
      labelClassName={labelClassName ?? accountAuthLabelClassName}
      leadingIcon={<LockKeyhole aria-hidden="true" className="h-4 w-4" />}
      trailingSlot={
        <button
          type="button"
          className={accountIconButtonClassName}
          disabled={props.disabled}
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? t("hidePassword") : t("showPassword")}
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Eye aria-hidden="true" className="h-4 w-4" />
          )}
        </button>
      }
    />
  );
}
