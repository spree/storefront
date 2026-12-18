import type * as React from "react";

import { cn } from "@/lib/utils";

function Textarea({
  className,
  ...props
}: React.ComponentProps<"textarea">): React.JSX.Element {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-24 w-full rounded-none border border-border bg-background px-4 py-3 text-body font-light text-foreground transition-colors outline-none motion-reduce:transition-none placeholder:text-muted-foreground enabled:hover:not-focus:border-foreground/40 focus:border-foreground disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-destructive aria-invalid:focus:border-destructive",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
