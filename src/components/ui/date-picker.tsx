"use client";

import {
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  createDatePickerController,
  DatePickerContent,
  DatePickerHint,
  DatePickerInput,
  DatePicker as DatePickerPrimitive,
  DatePickerTrigger,
} from "@ui-sdk/react/date-picker";
import * as React from "react";
import { CalendarIcon, ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

const pageButtonClassName =
  "flex size-10 items-center justify-center text-foreground outline-none transition-colors motion-reduce:transition-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-foreground data-disabled:pointer-events-none data-disabled:opacity-30";

interface DatePickerProps
  extends Omit<
    React.ComponentProps<typeof DatePickerInput>,
    "value" | "defaultValue" | "onChange" | "min" | "max" | "end"
  > {
  /** An ISO date such as `2026-12-24`, or `null`. */
  value: string | null;
  onValueChange: (value: string | null) => void;
  min?: string;
  max?: string;
  /** Sets the order a date is written in: `en-GB` is day first, `en-US` month first. */
  locale: string;
  labels: { choose: string; previousMonth: string; nextMonth: string };
}

/**
 * A date typed in the shopper's own format or picked from a calendar.
 *
 * Text that is no date, or one outside the bounds, stays on screen and leaves
 * the value as it was. The input's `validity.customError` tells.
 */
export function DatePicker({
  value,
  onValueChange,
  min,
  max,
  locale,
  labels,
  disabled,
  required,
  className,
  "aria-describedby": describedBy,
  ...props
}: DatePickerProps) {
  const [controller] = React.useState(createDatePickerController);
  const hintId = React.useId();
  const droppingText = React.useRef(false);

  // The primitive reports no change when the day it already holds is picked,
  // and would leave text that is no date on screen. Clearing drops that text;
  // the change to no date that comes with it is canceled below.
  const pickHeldDay = (day: string) => {
    droppingText.current = true;
    controller.clear();
    droppingText.current = false;
    onValueChange(day);
  };

  return (
    <DatePickerPrimitive
      controller={controller}
      value={value}
      onValueChange={(next, details) => {
        if (droppingText.current) {
          details.cancel();
          return;
        }
        onValueChange(typeof next === "string" ? next : null);
      }}
      min={min}
      max={max}
      locale={locale}
      disabled={disabled}
      required={required}
      weekdayFormat="two-letter"
      fixedWeeks
      className="relative"
    >
      <DatePickerInput
        // The primitive describes its input by the hint alone and drops the
        // prop, such as an error's id. The element given here can name both.
        render={
          <input
            aria-describedby={[describedBy, hintId].filter(Boolean).join(" ")}
          />
        }
        placeholder=" "
        className={cn(
          "peer h-12 w-full min-w-0 rounded-none border border-border bg-background pr-12 pl-4 text-body font-light text-foreground transition-colors outline-none motion-reduce:transition-none enabled:hover:not-focus:border-foreground/40 focus:border-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-destructive",
          className,
        )}
        {...props}
      />
      {/* Stands in for the placeholder, which can't be read from the locale. */}
      <DatePickerHint
        id={hintId}
        className="pointer-events-none absolute inset-y-0 left-4 hidden items-center text-body font-light text-muted-foreground peer-placeholder-shown:flex"
      />
      <DatePickerTrigger
        aria-label={labels.choose}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted-foreground outline-none transition-colors motion-reduce:transition-none hover:text-foreground focus-visible:text-foreground focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-inset data-disabled:pointer-events-none data-disabled:opacity-50"
      >
        <CalendarIcon className="size-5" />
      </DatePickerTrigger>
      <DatePickerContent
        aria-label={labels.choose}
        sideOffset={4}
        collisionPadding={8}
        className="z-50 origin-(--transform-origin) rounded-none border border-border bg-popover p-3 text-popover-foreground shadow-sm outline-hidden duration-100 motion-reduce:animate-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0"
      >
        <div className="flex items-center justify-between">
          <CalendarPrevious
            aria-label={labels.previousMonth}
            className={pageButtonClassName}
          >
            <ChevronLeft className="size-4" />
          </CalendarPrevious>
          <CalendarHeading className="text-body font-normal" />
          <CalendarNext
            aria-label={labels.nextMonth}
            className={pageButtonClassName}
          >
            <ChevronRight className="size-4" />
          </CalendarNext>
        </div>
        <CalendarGrid className="mt-2 border-collapse">
          <CalendarWeekdays>
            {(index) => (
              <CalendarWeekday
                index={index}
                className="size-10 text-center text-xs font-light text-muted-foreground"
              />
            )}
          </CalendarWeekdays>
          <CalendarWeeks>
            {(cell) => (
              <CalendarDay
                value={cell.date}
                onClick={
                  cell.date === value ? () => pickHeldDay(cell.date) : undefined
                }
                className="size-10 cursor-pointer text-center text-sm font-light tabular-nums outline-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-inset data-outside:text-muted-foreground data-today:font-medium data-today:underline data-today:underline-offset-4 data-disabled:pointer-events-none data-disabled:opacity-30 data-[selected]:bg-foreground data-[selected]:text-background data-[selected]:hover:bg-foreground"
              />
            )}
          </CalendarWeeks>
        </CalendarGrid>
      </DatePickerContent>
    </DatePickerPrimitive>
  );
}
