"use client";

import { Select as SelectPrimitive } from "radix-ui";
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
 * A native <select> can't hold images, so this is a Radix Select: a listbox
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
    <SelectPrimitive.Root
      value={selected?.code}
      onValueChange={onValueChange}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-invalid={ariaInvalid}
        className={cn(
          "group/country-select flex h-12 w-full min-w-0 cursor-pointer items-center gap-3 rounded-none border border-border bg-background px-4 text-left text-body font-light text-foreground transition-colors outline-none motion-reduce:transition-none enabled:hover:not-focus:border-foreground/40 focus:border-foreground data-[state=open]:border-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-destructive",
          className,
        )}
      >
        {selected && <CountryFlag country={selected.code} className="size-5" />}
        <span className="min-w-0 flex-1 truncate">
          <SelectPrimitive.Value />
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/country-select:rotate-180 motion-reduce:transition-none" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          collisionPadding={16}
          className="z-50 max-h-[min(20rem,var(--radix-select-content-available-height))] w-(--radix-select-trigger-width) overflow-hidden border border-border bg-popover text-popover-foreground shadow-lg data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0"
        >
          <SelectPrimitive.Viewport className="p-1">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.code}
                value={option.code}
                className="relative flex h-10 cursor-pointer items-center gap-3 px-3 pr-9 text-body font-light outline-none select-none data-[highlighted]:bg-muted data-[state=checked]:font-normal"
              >
                <CountryFlag country={option.code} className="size-5" />
                <SelectPrimitive.ItemText>
                  {option.label}
                </SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-3">
                  <CheckIcon className="size-4" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
