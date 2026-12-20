"use client";

import {
  CheckboxIndicator as CheckboxIndicatorPrimitive,
  Checkbox as CheckboxPrimitive,
} from "@ui-sdk/react/checkbox";
import type * as React from "react";
import { CheckIcon } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

function Checkbox({
  className,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive>) {
  return (
    <CheckboxPrimitive
      className={cn(
        "peer flex size-5 shrink-0 items-center justify-center rounded-none border border-foreground/40 bg-background text-background outline-none transition focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-55 data-checked:border-foreground data-checked:bg-foreground",
        className,
      )}
      {...props}
    >
      <CheckboxIndicatorPrimitive className="flex items-center justify-center text-current [&>svg]:size-3.5">
        <CheckIcon />
      </CheckboxIndicatorPrimitive>
    </CheckboxPrimitive>
  );
}

export { Checkbox };
