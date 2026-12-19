"use client";

import {
  DialogBackdrop as SheetBackdropPrimitive,
  DialogClose as SheetClosePrimitive,
  DialogContent as SheetContentPrimitive,
  DialogDescription as SheetDescriptionPrimitive,
  Dialog as SheetPrimitive,
  DialogTitle as SheetTitlePrimitive,
  DialogTrigger as SheetTriggerPrimitive,
} from "@ui-sdk/react/dialog";
import type * as React from "react";
import { CloseIcon, iconButtonClass } from "@/components/ui/close-icon";
import {
  closeAutoFocusTarget,
  EscapeGuardProvider,
  useEscapeGuard,
  useEscapeHandler,
} from "@/components/ui/dialog-compat";
import { asChildProps } from "@/components/ui/slot";
import { cn } from "@/lib/utils";

// A sheet is a modal dialog pinned to an edge. ui-sdk's Drawer moves its
// content itself with spring physics; Dialog keeps our slide animations.
function Sheet({
  onOpenChange,
  children,
  ...props
}: React.ComponentProps<typeof SheetPrimitive>) {
  const { handleOpenChange, handlerRef } = useEscapeGuard(onOpenChange);
  return (
    <EscapeGuardProvider handlerRef={handlerRef}>
      <SheetPrimitive onOpenChange={handleOpenChange} {...props}>
        {children}
      </SheetPrimitive>
    </EscapeGuardProvider>
  );
}

function SheetTrigger({
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof SheetTriggerPrimitive> & {
  asChild?: boolean;
}) {
  return (
    <SheetTriggerPrimitive {...props} {...asChildProps(asChild, children)} />
  );
}

function SheetClose({
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof SheetClosePrimitive> & { asChild?: boolean }) {
  return (
    <SheetClosePrimitive {...props} {...asChildProps(asChild, children)} />
  );
}

/** ui-sdk renders dialogs in the top layer where they are: no portal. */
function SheetPortal({ children }: { children?: React.ReactNode }) {
  return children;
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetBackdropPrimitive>) {
  return (
    <SheetBackdropPrimitive
      className={cn(
        "fixed inset-0 z-50 bg-black/45 duration-200 ease-out data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

const sheetSideClasses = {
  top: "inset-x-0 top-0 max-h-[85dvh] data-open:slide-in-from-top data-closed:slide-out-to-top",
  bottom:
    "inset-x-0 bottom-0 max-h-[85dvh] data-open:slide-in-from-bottom data-closed:slide-out-to-bottom",
  left: "inset-y-0 left-0 h-full w-full max-w-lg data-open:slide-in-from-left data-closed:slide-out-to-left",
  right:
    "inset-y-0 right-0 h-full w-full max-w-lg data-open:slide-in-from-right data-closed:slide-out-to-right",
} as const;

/** A bare close icon, for a sheet header that places it itself. */
function SheetCloseButton({
  className,
  children,
  "aria-label": ariaLabel = "Close",
  ...props
}: React.ComponentProps<typeof SheetClosePrimitive>) {
  return (
    <SheetClosePrimitive
      aria-label={ariaLabel}
      className={cn(iconButtonClass, className)}
      {...props}
    >
      {children ?? <CloseIcon className="size-3.5" />}
    </SheetClosePrimitive>
  );
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  overlayClassName,
  onEscapeKeyDown,
  onCloseAutoFocus,
  finalFocus,
  ...props
}: React.ComponentProps<typeof SheetContentPrimitive> & {
  side?: "top" | "right" | "bottom" | "left";
  showCloseButton?: boolean;
  overlayClassName?: string;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  useEscapeHandler(onEscapeKeyDown);
  return (
    <>
      <SheetOverlay className={overlayClassName} />
      <SheetContentPrimitive
        data-side={side}
        className={cn(
          "fixed z-50 flex min-h-0 flex-col overflow-hidden rounded-none bg-popover text-popover-foreground outline-none duration-300 ease-out data-open:animate-in data-closed:animate-out data-closed:duration-200 data-closed:ease-in motion-reduce:animate-none",
          sheetSideClasses[side],
          className,
        )}
        finalFocus={finalFocus ?? closeAutoFocusTarget(onCloseAutoFocus)}
        {...props}
      >
        {(state) => (
          <>
            {typeof children === "function" ? children(state) : children}
            {showCloseButton && (
              <SheetCloseButton className="absolute top-6 right-6" />
            )}
          </>
        )}
      </SheetContentPrimitive>
    </>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex shrink-0 items-center gap-4", className)}
      {...props}
    />
  );
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex shrink-0 flex-col gap-2", className)}
      {...props}
    />
  );
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetTitlePrimitive>) {
  return (
    <SheetTitlePrimitive
      className={cn(
        "text-2xl leading-tight font-light tracking-tight text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetDescriptionPrimitive>) {
  return (
    <SheetDescriptionPrimitive
      className={cn(
        "text-sm leading-6 font-light text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetClose,
  SheetCloseButton,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetOverlay,
  SheetPortal,
  SheetTitle,
  SheetTrigger,
};
