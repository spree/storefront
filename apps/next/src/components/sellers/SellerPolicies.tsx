"use client";

import type { Policy } from "@spree/sdk";
import {
  Sheet,
  SheetCloseButton,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

interface SellerPoliciesProps {
  policies: Policy[];
  label: string;
  closeLabel: string;
}

/**
 * A seller's policies as a row of small links under the about text; each
 * opens the full policy in a side sheet, so the header stays short.
 */
export function SellerPolicies({
  policies,
  label,
  closeLabel,
}: SellerPoliciesProps): React.JSX.Element {
  return (
    <nav aria-label={label} className="mt-5">
      <ul className="flex flex-wrap gap-x-6 gap-y-2">
        {policies.map((policy) => (
          <li key={policy.id}>
            <Sheet>
              <SheetTrigger className="cursor-pointer text-[0.8125rem] text-foreground uppercase underline decoration-1 underline-offset-4 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-offset-4">
                {policy.name}
              </SheetTrigger>
              <SheetContent
                side="right"
                showCloseButton={false}
                className="shadow-none"
              >
                <div className="grid min-h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border px-5 py-4">
                  <SheetTitle className="text-2xl leading-none font-light tracking-tight text-foreground">
                    {policy.name}
                  </SheetTitle>
                  <SheetCloseButton aria-label={closeLabel} />
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6">
                  {policy.body_html ? (
                    <div
                      className="prose prose-neutral max-w-none text-body font-light text-foreground prose-headings:font-light prose-a:text-foreground"
                      dangerouslySetInnerHTML={{ __html: policy.body_html }}
                    />
                  ) : (
                    <p className="whitespace-pre-wrap text-body font-light text-foreground">
                      {policy.body}
                    </p>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          </li>
        ))}
      </ul>
    </nav>
  );
}
