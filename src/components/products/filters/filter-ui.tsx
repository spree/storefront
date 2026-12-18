import type { ReactNode } from "react";
import { Check, ChevronDown } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/** The outlined toolbar button the filter triggers and the sort menu share. */
export function getFilterButtonClassName(
  isActive = false,
  sizeClassName = "h-10 px-3",
): string {
  return cn(
    "inline-flex items-center gap-2 rounded-none border text-sm font-light transition-colors motion-reduce:transition-none focus-visible:border-foreground data-[state=open]:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40",
    sizeClassName,
    isActive
      ? "border-foreground bg-foreground text-background"
      : "border-foreground/80 bg-background text-foreground enabled:hover:not-focus-visible:not-data-[state=open]:border-foreground/40",
  );
}

export function FilterAccordionItem({
  activeCount,
  children,
  isOpen,
  label,
  onToggle,
}: {
  activeCount?: number;
  children: ReactNode;
  isOpen: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <section className="border-b border-border">
      <button
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-4 py-5 text-left text-body focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        onClick={onToggle}
        type="button"
      >
        <div className="flex items-center gap-3">
          <span className="font-light text-foreground">{label}</span>
          {activeCount ? (
            <span className="text-sm text-muted-foreground">
              ({activeCount})
            </span>
          ) : null}
        </div>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "h-4 w-4 text-muted-foreground transition-transform motion-reduce:transition-none",
            isOpen && "rotate-180",
          )}
        />
      </button>
      {isOpen ? <div className="pb-5">{children}</div> : null}
    </section>
  );
}

export function CheckboxIndicator({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-4 w-4 shrink-0 items-center justify-center border transition-colors",
        selected
          ? "border-foreground bg-foreground text-background"
          : "border-input bg-background text-transparent",
      )}
    >
      <Check className="h-3 w-3" />
    </span>
  );
}

export function RadioIndicator({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors",
        selected ? "border-foreground" : "border-input",
      )}
    >
      <span
        className={cn(
          "h-2 w-2 rounded-full transition-colors",
          selected ? "bg-foreground" : "bg-transparent",
        )}
      />
    </span>
  );
}

export interface FilterChoice {
  id: string;
  label: string;
  selected: boolean;
  count?: number;
}

/** Single-choice list (price, availability) with radio indicators. */
export function FilterChoiceList({
  choices,
  onSelect,
}: {
  choices: FilterChoice[];
  onSelect: (choiceId: string) => void;
}) {
  return (
    <div className="space-y-2">
      {choices.map((choice) => (
        <button
          aria-pressed={choice.selected}
          className="flex w-full items-center gap-3 text-left text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          key={choice.id}
          onClick={() => onSelect(choice.id)}
          type="button"
        >
          <RadioIndicator selected={choice.selected} />
          <span className="flex-1">{choice.label}</span>
          {choice.count !== undefined ? (
            <span className="text-sm text-muted-foreground">
              {choice.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}
