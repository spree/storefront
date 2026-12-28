"use client";

import {
  TimeInput as TimeInputPrimitive,
  TimeInputSegment,
} from "@ui-sdk/react/time-input";
import type * as React from "react";
import { cn } from "@/lib/utils";

/**
 * A time of day on the clock the locale uses. The value is a 24-hour time such
 * as `14:30`, or `null` until every part is filled in.
 */
export function TimeInput({
  className,
  ...props
}: Omit<React.ComponentProps<typeof TimeInputPrimitive>, "children">) {
  return (
    <TimeInputPrimitive
      className={cn(
        "flex h-12 items-center rounded-none border border-border bg-background px-4 text-body font-light text-foreground transition-colors motion-reduce:transition-none focus-within:border-foreground aria-invalid:border-destructive data-disabled:cursor-not-allowed data-disabled:bg-muted data-disabled:text-muted-foreground",
        className,
      )}
      {...props}
    >
      {({ segments }) =>
        segments.map((segment, index) => (
          <TimeInputSegment
            key={`${segment.type}-${index}`}
            segment={segment}
            className="field-sizing-content min-w-[2ch] bg-transparent text-center tabular-nums data-[type=dayPeriod]:min-w-[1.8em] data-[type=literal]:min-w-0 outline-none placeholder:text-muted-foreground focus:bg-muted data-[type=literal]:whitespace-pre data-[type=literal]:text-muted-foreground"
          />
        ))
      }
    </TimeInputPrimitive>
  );
}
