import { renderElement } from "@ui-sdk/react/primitive";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { asChildProps } from "@/components/ui/slot";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-3 py-0.5 text-xs font-normal whitespace-nowrap transition-colors focus-visible:border-black focus-visible:[outline:1px_solid_black] dark:focus-visible:border-white dark:focus-visible:[outline:1px_solid_white] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:[outline:1px_solid_theme(colors.destructive)] [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-foreground text-background [a]:hover:bg-foreground/80",
        secondary:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        destructive:
          "bg-destructive/10 text-destructive focus-visible:border-destructive focus-visible:[outline:1px_solid_theme(colors.destructive)] dark:bg-destructive/20 [a]:hover:bg-destructive/20",
        outline:
          "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost:
          "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        link: "text-primary underline-offset-4 hover:underline",
        // Offer badges laid over catalog images (sale, preorder).
        sale: "pointer-events-none h-auto rounded-full border-0 bg-background px-3 py-1 leading-5 font-normal text-destructive",
        offer:
          "pointer-events-none h-auto rounded-full border-0 bg-background px-3 py-1 leading-5 font-normal text-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant = "default",
  asChild = false,
  children,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const { render, children: content } = asChildProps(asChild, children);

  return renderElement(
    "span",
    {
      "data-slot": "badge",
      "data-variant": variant,
      className: cn(badgeVariants({ variant }), className),
      ...props,
      children: content,
    },
    render,
  );
}

export { Badge, badgeVariants };
