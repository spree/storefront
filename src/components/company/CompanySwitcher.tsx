"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

interface CompanySwitcherProps {
  current: string;
  /** Every company the customer may act for, parents before their divisions. */
  options: { id: string; name: string; depth: number; href: string }[];
}

/** Moves between the companies a customer may act for. */
export function CompanySwitcher({ current, options }: CompanySwitcherProps) {
  const t = useTranslations("company");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <NativeSelect
      className="w-full sm:w-72"
      aria-label={t("switchCompany")}
      value={current}
      disabled={pending}
      onChange={(event) => {
        const option = options.find(({ id }) => id === event.target.value);
        if (option) startTransition(() => router.push(option.href));
      }}
    >
      {options.map(({ id, name, depth }) => (
        <NativeSelectOption key={id} value={id}>
          {`${"– ".repeat(depth)}${name}`}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
