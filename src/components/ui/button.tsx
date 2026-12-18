import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type * as React from "react";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-md border text-[0.8125rem] leading-4 font-normal uppercase tracking-normal whitespace-nowrap cursor-pointer transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-55 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-foreground bg-foreground text-background hover:bg-foreground/85",
        outline:
          "border-foreground bg-background text-foreground hover:bg-muted aria-expanded:bg-muted",
        secondary:
          "border-foreground bg-background text-foreground hover:bg-muted aria-expanded:bg-muted",
        ghost:
          "border-transparent bg-transparent text-body font-light normal-case text-foreground underline-offset-4 decoration-1 hover:underline aria-expanded:underline",
        destructive:
          "border-destructive bg-destructive text-primary-foreground hover:brightness-95",
        link: "border-transparent text-body font-light normal-case text-foreground underline underline-offset-4 decoration-1 hover:decoration-foreground/50",
      },
      size: {
        default: "h-12 px-6",
        xs: "h-8 gap-1 px-3 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-10 px-4 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-14 px-8",
        icon: "size-8",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-7",
        "icon-lg": "size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
