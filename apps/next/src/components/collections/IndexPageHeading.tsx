import type { ReactNode } from "react";

/** Heading of a directory page (collections, sellers). */
export function IndexPageHeading({
  title,
  count,
  countLabel,
  children,
}: {
  title: string;
  /** Shown as a grey "(N)" beside the title. */
  count?: number;
  /** What screen readers hear for the count, such as "12 sellers". */
  countLabel?: string;
  children?: ReactNode;
}): React.JSX.Element {
  return (
    <header className="w-full px-5 pt-10 pb-10 md:px-8 md:pt-16 md:pb-14">
      <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <h1 className="min-w-0 text-display break-words text-balance text-foreground">
          {title}
        </h1>
        {count !== undefined && count > 0 && (
          <p className="shrink-0 text-display text-muted-foreground tabular-nums">
            <span aria-hidden="true">({count})</span>
            {countLabel && <span className="sr-only">{countLabel}</span>}
          </p>
        )}
      </div>
      {children ? (
        <div className="mt-5 max-w-2xl text-body text-muted-foreground">
          {children}
        </div>
      ) : null}
    </header>
  );
}

/** The empty-state panel under a directory heading. */
export function IndexEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}): React.JSX.Element {
  return (
    <div className="bg-muted p-8 md:p-12">
      <h2 className="text-2xl font-light tracking-tight text-foreground md:text-3xl">
        {title}
      </h2>
      {description && (
        <p className="mt-4 max-w-2xl text-body text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-6 flex flex-wrap gap-3">{action}</div>}
    </div>
  );
}
