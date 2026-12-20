import type { ComponentProps, HTMLAttributes, ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * The account page's frame, shared by the page and its skeleton. It is at
 * least a screen tall, so the footer starts below the fold whatever the
 * section holds: swapping a skeleton for content of another height then moves
 * nothing the shopper can see.
 */
export const accountShellClassName =
  "mx-auto min-h-screen w-full max-w-7xl space-y-8 px-5 py-8 sm:py-12 md:px-8 lg:py-16";

/** An underlined link inside running text, such as "Sign up". */
export const accountInlineLinkClassName =
  "font-light text-foreground underline decoration-1 underline-offset-4 transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

/** A sentence-case text link with a thin underline. */
export const accountTextLinkClassName =
  "inline-flex w-fit max-w-full items-center gap-1 text-body font-light text-foreground underline decoration-1 underline-offset-4 transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

export const accountAuthLabelClassName = "text-sm font-normal text-foreground";

export const accountAuthInputClassName =
  "h-12 rounded-none bg-background text-body font-light";

/** A small uppercase caption above a value or a title. */
export const accountEyebrowClassName =
  "text-[0.8125rem] leading-4 font-normal uppercase text-muted-foreground";

/**
 * A bare icon action: the icon sets the layout size, and a transparent
 * pseudo-element widens the pointer target to 44px.
 */
export const accountIconButtonClassName =
  "relative inline-flex h-fit w-fit shrink-0 cursor-pointer items-center justify-center p-0 text-muted-foreground transition-colors before:absolute before:top-1/2 before:left-1/2 before:h-full before:min-h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-[''] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&>svg]:pointer-events-none [&>svg]:block [&>svg]:shrink-0";

type HeadingLevel = "h1" | "h2" | "h3";

export function AccountPageHeader({
  action,
  description,
  label,
  title,
}: {
  action?: ReactNode;
  description?: ReactNode;
  label?: ReactNode;
  title: ReactNode;
}) {
  return (
    <header className="border-b border-border pb-6">
      {label && <p className={accountEyebrowClassName}>{label}</p>}
      <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          {/* The section below owns the page's h1; this names the customer. */}
          <p className="text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl">
            {title}
          </p>
          {description && (
            <p className="mt-3 text-body font-light text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </header>
  );
}

export function AccountSectionHeader({
  action,
  as: Heading = "h2",
  description,
  title,
}: {
  action?: ReactNode;
  as?: HeadingLevel;
  description?: ReactNode;
  title: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-border pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <Heading className="text-xl font-light tracking-tight text-foreground">
          {title}
        </Heading>
        {description && (
          <p className="mt-2 max-w-2xl text-body font-light text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function AccountSurface({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn(
        "rounded-none border border-border bg-background p-5 text-foreground sm:p-8",
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}

export function AccountEmptyState({
  action,
  as: Heading = "h2",
  description,
  icon,
  title,
}: {
  action?: ReactNode;
  as?: HeadingLevel;
  description?: ReactNode;
  icon?: ReactNode;
  title: ReactNode;
}) {
  return (
    <AccountSurface className="text-center">
      {icon && (
        <div className="mx-auto flex h-12 w-12 items-center justify-center bg-muted text-muted-foreground">
          {icon}
        </div>
      )}
      <Heading className="mt-5 text-xl font-light tracking-tight text-foreground">
        {title}
      </Heading>
      {description && (
        <p className="mx-auto mt-3 max-w-md text-body font-light text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </AccountSurface>
  );
}

export function AccountPill({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-border px-3 py-1 text-xs font-normal text-muted-foreground",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function AccountMessage({
  children,
  className,
  tone = "default",
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  tone?: "default" | "error" | "success";
}) {
  const toneClassName = {
    default: "border-border bg-muted text-muted-foreground",
    error: "border-destructive/35 bg-destructive/5 text-destructive",
    success: "border-border bg-muted text-foreground",
  }[tone];

  return (
    <div
      className={cn(
        "flex gap-3 border p-4 text-body font-light",
        toneClassName,
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

/** A label/value block inside an order or profile card. */
export function AccountInfoBlock({
  label,
  value,
}: {
  label: ReactNode;
  value: ReactNode;
}) {
  return (
    <div>
      <p className={accountEyebrowClassName}>{label}</p>
      <div className="mt-2 text-body font-light text-foreground break-words">
        {value}
      </div>
    </div>
  );
}

type AccountFieldProps = ComponentProps<typeof Input> & {
  id: string;
  label: ReactNode;
  labelClassName?: string;
  leadingIcon?: ReactNode;
  trailingSlot?: ReactNode;
  description?: ReactNode;
  error?: ReactNode;
};

/**
 * A labelled text input: optional leading icon, trailing control (such as a
 * show-password toggle), help text and error.
 */
export function AccountField({
  className,
  description,
  error,
  id,
  label,
  labelClassName,
  leadingIcon,
  trailingSlot,
  ...props
}: AccountFieldProps) {
  const descriptionId = description ? `${id}-description` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy =
    [props["aria-describedby"], descriptionId, errorId]
      .filter(Boolean)
      .join(" ") || undefined;
  const input = (
    <Input
      {...props}
      id={id}
      aria-describedby={describedBy}
      aria-invalid={error ? true : props["aria-invalid"]}
      className={cn(
        leadingIcon && "pl-11",
        trailingSlot && "pr-12",
        error &&
          "border-destructive enabled:hover:not-focus:border-destructive focus:border-destructive",
        className,
      )}
    />
  );

  return (
    <div>
      <label
        htmlFor={id}
        className={cn(
          "mb-2 block text-sm font-normal text-foreground",
          labelClassName,
        )}
      >
        {label}
      </label>
      {leadingIcon || trailingSlot ? (
        <div className="relative">
          {leadingIcon && (
            <span className="pointer-events-none absolute top-1/2 left-4 flex h-4 w-4 -translate-y-1/2 items-center justify-center text-muted-foreground">
              {leadingIcon}
            </span>
          )}
          {input}
          {trailingSlot && (
            <span className="absolute top-1/2 right-3 flex -translate-y-1/2 items-center">
              {trailingSlot}
            </span>
          )}
        </div>
      ) : (
        input
      )}
      {description && (
        <p
          id={descriptionId}
          className="text-body font-light mt-2 text-muted-foreground"
        >
          {description}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          className="text-body font-light mt-2 text-destructive"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}
