"use client";

import { bindPersistentLayer } from "@ui-sdk/core";
import { useTheme } from "next-themes";
import { type ReactNode, useEffect, useRef } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "@/components/ui/icons";

/**
 * Dialogs open in the browser's top layer, above any z-index, and make the
 * rest of the page inert. This wrapper joins the top layer and stays usable,
 * so toasts show and take presses over an open dialog.
 */
function AboveModals({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wrapper = ref.current;
    if (!wrapper || typeof wrapper.showPopover !== "function") return;
    wrapper.showPopover();
    const release = bindPersistentLayer(wrapper);
    return () => {
      release();
      wrapper.hidePopover();
    };
  }, []);

  return (
    <div
      ref={ref}
      popover="manual"
      className="inset-auto m-0 size-0 overflow-visible border-0 bg-transparent p-0"
    >
      {children}
    </div>
  );
}

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <AboveModals>
      <Sonner
        theme={theme as ToasterProps["theme"]}
        className="toaster group"
        icons={{
          success: <CircleCheckIcon className="size-4" />,
          info: <InfoIcon className="size-4" />,
          warning: <TriangleAlertIcon className="size-4" />,
          error: <OctagonXIcon className="size-4" />,
          loading: <Loader2Icon className="size-4 animate-spin" />,
        }}
        style={
          {
            "--normal-bg": "var(--popover)",
            "--normal-text": "var(--popover-foreground)",
            "--normal-border": "var(--border)",
            "--border-radius": "0px",
          } as React.CSSProperties
        }
        toastOptions={{
          classNames: {
            toast: "cn-toast",
          },
        }}
        {...props}
      />
    </AboveModals>
  );
};

export { Toaster };
