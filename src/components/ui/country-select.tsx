"use client";

import {
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  Select as SelectPrimitive,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { CountryFlag } from "@/components/ui/country-flag";
import { CheckIcon, ChevronDownIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export interface CountryOption {
  /** ISO 3166-1 alpha-2 code; also the option's value. */
  code: string;
  label: string;
}

interface CountrySelectProps {
  id?: string;
  value: string;
  options: readonly CountryOption[];
  onValueChange: (code: string) => void;
  disabled?: boolean;
  className?: string;
  "aria-invalid"?: boolean;
}

/**
 * A country picker that shows each country's flag, styled like NativeSelect.
 * A native <select> can't hold images, so this is a ui-sdk Select: a listbox
 * with arrow keys and type-to-jump. Prefer NativeSelect in address forms,
 * where browser autofill needs a real <select>.
 */
export function CountrySelect({
  id,
  value,
  options,
  onValueChange,
  disabled,
  className,
  "aria-invalid": ariaInvalid,
}: CountrySelectProps) {
  const selected = options.find(
    (option) => option.code.toLowerCase() === value.toLowerCase(),
  );

  return (
    <SelectPrimitive
      items={options.map((option) => ({
        value: option.code,
        label: option.label,
      }))}
      value={selected?.code ?? null}
      onValueChange={(code) => {
        if (typeof code === "string") onValueChange(code);
      }}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        aria-invalid={ariaInvalid}
        className={cn(
          "group/country-select flex h-12 w-full min-w-0 cursor-pointer items-center gap-3 rounded-none border border-border bg-background px-4 text-left text-body font-light text-foreground transition-colors outline-none motion-reduce:transition-none enabled:hover:not-focus:not-data-[open]:border-foreground/40 focus:border-foreground data-open:border-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-destructive",
          className,
        )}
      >
        {selected && <CountryFlag country={selected.code} className="size-5" />}
        <span className="min-w-0 flex-1 truncate">
          <SelectValue />
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform group-data-open/country-select:rotate-180 motion-reduce:transition-none"
        />
      </SelectTrigger>

      <SelectContent
        sideOffset={4}
        collisionPadding={16}
        className="z-50 max-h-[min(20rem,var(--available-height))] w-(--anchor-width) overflow-y-auto border border-border bg-popover p-1 text-popover-foreground shadow-lg data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
      >
        {options.map((option) => (
          <SelectItem
            key={option.code}
            value={option.code}
            label={option.label}
            className="relative flex h-10 cursor-pointer items-center gap-3 px-3 pr-9 text-body font-light outline-none select-none data-highlighted:bg-muted data-[selected]:font-normal"
          >
            <CountryFlag country={option.code} className="size-5" />
            <SelectItemText>{option.label}</SelectItemText>
            <SelectItemIndicator className="absolute right-3">
              <CheckIcon className="size-4" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </SelectPrimitive>
  );
}
