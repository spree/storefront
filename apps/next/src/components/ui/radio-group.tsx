"use client";

import {
  RadioGroup as RadioGroupPrimitive,
  RadioIndicator as RadioIndicatorPrimitive,
  Radio as RadioPrimitive,
} from "@ui-sdk/react/radio";
import type * as React from "react";

import { cn } from "@/lib/utils";

type RadioGroupProps = Omit<
  React.ComponentProps<typeof RadioGroupPrimitive>,
  "value" | "defaultValue" | "onValueChange"
> & {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
};

function RadioGroup({
  className,
  value,
  defaultValue,
  onValueChange,
  ...props
}: RadioGroupProps): React.JSX.Element {
  return (
    <RadioGroupPrimitive
      // An empty string selected nothing in Radix; ui-sdk spells that null.
      value={value === "" ? null : value}
      defaultValue={defaultValue === "" ? null : defaultValue}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange?.(next);
      }}
      className={cn("grid w-full gap-2", className)}
      {...props}
    />
  );
}

function RadioGroupItem({
  className,
  ...props
}: React.ComponentProps<typeof RadioPrimitive>): React.JSX.Element {
  return (
    <RadioPrimitive
      className={cn(
        "peer flex size-5 shrink-0 items-center justify-center rounded-full border border-foreground/40 bg-background outline-none transition focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-55 data-checked:border-foreground",
        className,
      )}
      {...props}
    >
      <RadioIndicatorPrimitive className="flex items-center justify-center">
        <span className="block size-2.5 rounded-full bg-foreground" />
      </RadioIndicatorPrimitive>
    </RadioPrimitive>
  );
}

export { RadioGroup, RadioGroupItem };
