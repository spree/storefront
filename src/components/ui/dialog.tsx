"use client";

import {
  DialogBackdrop as DialogBackdropPrimitive,
  DialogClose as DialogClosePrimitive,
  DialogContent as DialogContentPrimitive,
  DialogDescription as DialogDescriptionPrimitive,
  Dialog as DialogPrimitive,
  DialogTitle as DialogTitlePrimitive,
  DialogTrigger as DialogTriggerPrimitive,
} from "@ui-sdk/react/dialog";
import type * as React from "react";
import { buttonVariants } from "@/components/ui/button";
import { CloseIcon, iconButtonClass } from "@/components/ui/close-icon";
import {
  closeAutoFocusTarget,
  EscapeGuardProvider,
  useEscapeGuard,
  useEscapeHandler,
} from "@/components/ui/dialog-compat";
import { asChildProps } from "@/components/ui/slot";
import { cn } from "@/lib/utils";

function Dialog({
  onOpenChange,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive>) {
  const { handleOpenChange, handlerRef } = useEscapeGuard(onOpenChange);
  return (
    <EscapeGuardProvider handlerRef={handlerRef}>
      <DialogPrimitive onOpenChange={handleOpenChange} {...props}>
        {children}
      </DialogPrimitive>
    </EscapeGuardProvider>
  );
}

function DialogTrigger({
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof DialogTriggerPrimitive> & {
  asChild?: boolean;
}) {
  return (
    <DialogTriggerPrimitive {...props} {...asChildProps(asChild, children)} />
  );
}

/** ui-sdk renders dialogs in the top layer where they are: no portal. */
function DialogPortal({ children }: { children?: React.ReactNode }) {
  return children;
}

function DialogClose({
  asChild,
  children,
  ...props
}: React.ComponentProps<typeof DialogClosePrimitive> & { asChild?: boolean }) {
  return (
    <DialogClosePrimitive {...props} {...asChildProps(asChild, children)} />
  );
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogBackdropPrimitive>) {
  return (
    <DialogBackdropPrimitive
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/35 duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}

type DialogContentProps = React.ComponentProps<
  typeof DialogContentPrimitive
> & {
  showCloseButton?: boolean;
  onEscapeKeyDown?: (event: KeyboardEvent) => void;
  onCloseAutoFocus?: (event: Event) => void;
};

function DialogContent({
  className,
  children,
  showCloseButton = true,
  onEscapeKeyDown,
  onCloseAutoFocus,
  finalFocus,
  ...props
}: DialogContentProps) {
  useEscapeHandler(onEscapeKeyDown);
  return (
    <>
      <DialogOverlay />
      <DialogContentPrimitive
        className={cn(
          "fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-none bg-popover p-6 text-body font-light text-popover-foreground shadow-sm duration-150 outline-none sm:p-8 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 motion-reduce:animate-none",
          className,
        )}
        finalFocus={finalFocus ?? closeAutoFocusTarget(onCloseAutoFocus)}
        {...props}
      >
        {(state) => (
          <>
            {typeof children === "function" ? children(state) : children}
            {showCloseButton && (
              <DialogClosePrimitive
                aria-label="Close"
                className={cn(
                  iconButtonClass,
                  "absolute top-7 right-6 sm:top-9 sm:right-8",
                )}
              >
                <CloseIcon />
              </DialogClosePrimitive>
            )}
          </>
        )}
      </DialogContentPrimitive>
    </>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-3", className)}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogClosePrimitive
          data-variant="outline"
          data-size="default"
          className={buttonVariants({ variant: "outline" })}
        >
          Close
        </DialogClosePrimitive>
      )}
    </div>
  );
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogTitlePrimitive>) {
  return (
    <DialogTitlePrimitive
      className={cn(
        "pr-8 text-2xl leading-tight font-light tracking-tight text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogDescriptionPrimitive>) {
  return (
    <DialogDescriptionPrimitive
      className={cn(
        "text-sm leading-6 font-light text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
