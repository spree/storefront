import { cn } from "@/lib/utils";

/**
 * Placeholders shaped like the account pages they stand in for: the same
 * frames, borders and spacing, with muted bars where text will be. Each
 * announces itself once through `label` and hides its bars from assistive
 * technology.
 */

const PULSE = "animate-pulse motion-reduce:animate-none";

function Bar({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("h-4 bg-muted", className)} />;
}

/** A page section: its heading over a rule, then rows of text. */
export function AccountContentSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className={cn("space-y-6", PULSE)}>
      <span className="sr-only">{label}</span>
      <div className="border border-border bg-background p-5 sm:p-8">
        <div className="border-b border-border pb-4">
          <Bar className="h-6 w-40" />
        </div>
      </div>
      <div className="border border-border bg-background p-5 sm:p-8">
        <div className="space-y-6">
          {[0, 1, 2].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between gap-6 border-b border-border pb-6 last:border-b-0 last:pb-0"
            >
              <div className="flex-1 space-y-3">
                <Bar className="w-1/3" />
                <Bar className="w-1/2" />
              </div>
              <Bar className="h-10 w-24" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The whole account page: the customer header, the menu and a section. */
export function AccountShellSkeleton({ label }: { label: string }) {
  return (
    <section
      className={cn(
        "mx-auto w-full max-w-7xl space-y-8 px-5 py-8 sm:py-12 md:px-8 lg:py-16",
        PULSE,
      )}
    >
      <div role="status">
        <span className="sr-only">{label}</span>
      </div>
      <div aria-hidden="true" className="border-b border-border pb-6">
        <Bar className="h-3 w-24" />
        <div className="mt-4 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3">
            <Bar className="h-9 w-64 max-w-full" />
            <Bar className="w-48" />
          </div>
          <Bar className="h-12 w-32" />
        </div>
      </div>

      <div aria-hidden="true" className="grid gap-10 lg:grid-cols-4 lg:gap-14">
        <div className="border-t border-border">
          {[0, 1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="border-b border-border py-4">
              <Bar className="w-2/3" />
            </div>
          ))}
        </div>
        <div className="space-y-6 lg:col-span-3">
          <div className="border border-border bg-background p-5 sm:p-8">
            <div className="border-b border-border pb-4">
              <Bar className="h-6 w-40" />
            </div>
          </div>
          <div className="h-64 border border-border bg-background" />
        </div>
      </div>
    </section>
  );
}

/** The sign-in card: its centred heading, two fields and the button. */
export function AuthShellSkeleton({ label }: { label: string }) {
  return (
    <section className="mx-auto flex min-h-160 w-full max-w-304 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div
        role="status"
        className={cn(
          "w-full max-w-160 border border-border bg-background p-6 sm:p-10 lg:p-12",
          PULSE,
        )}
      >
        <span className="sr-only">{label}</span>
        <div aria-hidden="true" className="flex flex-col items-center gap-4">
          <Bar className="h-9 w-1/2" />
          <Bar className="w-2/3" />
        </div>
        <div aria-hidden="true" className="mt-10 space-y-5">
          {[0, 1].map((field) => (
            <div key={field} className="space-y-2">
              <Bar className="h-3.5 w-20" />
              <div className="h-12 border border-border" />
            </div>
          ))}
          <div className="h-12 bg-muted" />
        </div>
      </div>
    </section>
  );
}
