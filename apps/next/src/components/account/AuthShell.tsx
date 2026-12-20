import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CircleAlert, CircleCheck, Mail } from "@/components/ui/icons";
import { AccountMessage } from "./AccountUi";

/** The centred card that frames sign-in, sign-up and password pages. */
export function AuthShell({
  children,
  description,
  footer,
  label,
  supportingContent,
  title,
}: {
  children?: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  label?: ReactNode;
  supportingContent?: ReactNode;
  title: ReactNode;
}) {
  return (
    <section className="mx-auto flex min-h-160 w-full max-w-304 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div className="w-full max-w-160 rounded-none border border-border bg-background p-6 text-foreground sm:p-10 lg:p-12">
        <div className="text-center">
          {label && (
            <p className="text-[0.8125rem] text-muted-foreground uppercase">
              {label}
            </p>
          )}
          <h1
            className={`text-3xl leading-tight font-light tracking-tight break-words text-foreground md:text-4xl ${label ? "mt-4" : ""}`}
          >
            {title}
          </h1>
          {description && (
            <div className="mx-auto mt-4 max-w-md text-body font-light text-muted-foreground">
              {description}
            </div>
          )}
          {supportingContent && (
            <div className="mx-auto mt-3 max-w-md text-body font-light text-muted-foreground">
              {supportingContent}
            </div>
          )}
        </div>

        {children && <div className="mt-10">{children}</div>}

        {footer && (
          <div className="mt-6 text-center text-body font-light text-muted-foreground">
            {footer}
          </div>
        )}
      </div>
    </section>
  );
}

export function AuthMessage({
  children,
  tone,
}: {
  children: ReactNode;
  tone: "error" | "success";
}) {
  return (
    <AccountMessage
      role={tone === "error" ? "alert" : "status"}
      className={
        tone === "error"
          ? "border-destructive bg-muted px-4 py-3 text-destructive"
          : "border-border bg-muted px-4 py-3 text-foreground"
      }
    >
      {tone === "error" ? (
        <CircleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      ) : (
        <Mail aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      )}
      <div className="text-body font-light">{children}</div>
    </AccountMessage>
  );
}

export function AuthSubmitButton({
  disabled,
  children,
}: {
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <Button className="w-full" disabled={disabled} type="submit">
      {children}
    </Button>
  );
}

/** A centred icon over a short message, for success and invalid-link states. */
export function AuthStatus({
  children,
  description,
  tone,
}: {
  children?: ReactNode;
  description: ReactNode;
  tone: "error" | "success";
}) {
  return (
    <div className="space-y-6 text-center">
      <div
        className={`mx-auto flex h-12 w-12 items-center justify-center border ${
          tone === "error"
            ? "border-destructive text-destructive"
            : "border-border text-foreground"
        }`}
      >
        {tone === "error" ? (
          <CircleAlert aria-hidden="true" className="h-5 w-5" />
        ) : (
          <CircleCheck aria-hidden="true" className="h-5 w-5" />
        )}
      </div>
      <div className="mx-auto max-w-md text-body font-light text-muted-foreground">
        {description}
      </div>
      {children}
    </div>
  );
}
