import type { ReactNode } from "react";
import { RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";

/** Checkout text inputs and selects: taller than the default primitive. */
export const checkoutFieldClassName =
  "h-12 rounded-none bg-background px-4 text-body font-light tracking-normal normal-case";

/** The border, background and hover of one row in a bordered option list. */
export function checkoutOptionRowClassName(
  selected: boolean,
  index: number,
): string {
  return cn(
    index > 0 && "border-t border-border",
    selected ? "bg-muted" : "bg-background hover:bg-muted",
  );
}

/** A main checkout section title, with an optional description and action. */
export function CheckoutSectionHeader({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div>
        <h2 className="text-xl font-light tracking-tight text-foreground">
          {title}
        </h2>
        {description && (
          <p className="mt-2 text-sm font-light text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** A checkout subsection title, such as the billing address or shipping method. */
export function CheckoutSubsectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-lg font-light text-foreground">{children}</h3>;
}

/** A bordered error box listing a section's problems. */
export function CheckoutErrors({
  errors,
  className,
}: {
  errors?: ReactNode[];
  className?: string;
}) {
  if (!errors || errors.length === 0) return null;

  return (
    <div
      className={cn("border border-destructive bg-muted px-4 py-3", className)}
    >
      {errors.map((error, index) => (
        <p key={index} className="text-body font-light text-destructive">
          {error}
        </p>
      ))}
    </div>
  );
}

/** A bordered box holding a neutral note, such as a placeholder. */
export function CheckoutNotice({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("border border-border px-5 py-5", className)}>
      <div className="text-body font-light text-muted-foreground">
        {children}
      </div>
    </div>
  );
}

/**
 * One option of a bordered radio list. The whole row is the radio's label, so
 * its accessible name is the label text followed by the trailing text.
 */
export function CheckoutRadioOption({
  value,
  label,
  description,
  trailing,
  disabled,
  className,
}: {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  trailing?: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center justify-between gap-4 text-left transition has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-55",
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-4">
        <RadioGroupItem value={value} disabled={disabled} />
        <span className="min-w-0">
          <span className="block text-body font-light text-foreground">
            {label}
          </span>
          {description ? (
            <span className="mt-1 block text-sm font-light text-muted-foreground">
              {description}
            </span>
          ) : null}
        </span>
      </span>
      {trailing ? (
        <span className="shrink-0 text-body font-light text-foreground">
          {trailing}
        </span>
      ) : null}
    </label>
  );
}
