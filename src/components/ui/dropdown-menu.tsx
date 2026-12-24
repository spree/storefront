"use client";

import {
  createMenuController,
  MenuCheckboxItem as MenuCheckboxItemPrimitive,
  MenuContent as MenuContentPrimitive,
  MenuGroup as MenuGroupPrimitive,
  MenuItemIndicator as MenuItemIndicatorPrimitive,
  MenuItem as MenuItemPrimitive,
  Menu as MenuPrimitive,
  MenuRadioGroup as MenuRadioGroupPrimitive,
  MenuRadioItem as MenuRadioItemPrimitive,
  MenuSeparator as MenuSeparatorPrimitive,
  MenuSubContent as MenuSubContentPrimitive,
  MenuSub as MenuSubPrimitive,
  MenuSubTrigger as MenuSubTriggerPrimitive,
  MenuTrigger as MenuTriggerPrimitive,
} from "@ui-sdk/react/menu";
import { type ComponentProps, type ReactNode, useId } from "react";
import { CheckIcon, ChevronRightIcon } from "@/components/ui/icons";
import { asChildProps } from "@/components/ui/slot";
import { cn } from "@/lib/utils";

function DropdownMenu({ ...props }: ComponentProps<typeof MenuPrimitive>) {
  return <MenuPrimitive {...props} />;
}

/** ui-sdk renders menus in the top layer where they are: no portal. */
function DropdownMenuPortal({ children }: { children?: ReactNode }) {
  return children;
}

function DropdownMenuTrigger({
  asChild,
  children,
  ...props
}: ComponentProps<typeof MenuTriggerPrimitive> & { asChild?: boolean }) {
  return (
    <MenuTriggerPrimitive {...props} {...asChildProps(asChild, children)} />
  );
}

function DropdownMenuContent({
  className,
  align = "start",
  sideOffset = 4,
  ...props
}: ComponentProps<typeof MenuContentPrimitive>) {
  return (
    <MenuContentPrimitive
      sideOffset={sideOffset}
      align={align}
      className={cn(
        "z-50 max-h-(--available-height) w-(--anchor-width) min-w-48 origin-(--transform-origin) overflow-x-hidden overflow-y-auto bg-popover p-1 text-popover-foreground border border-border duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-closed:overflow-hidden data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 shadow-sm rounded-none",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuGroup({
  ...props
}: ComponentProps<typeof MenuGroupPrimitive>) {
  return <MenuGroupPrimitive {...props} />;
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: ComponentProps<typeof MenuItemPrimitive> & {
  inset?: boolean;
  variant?: "default" | "destructive";
}) {
  return (
    <MenuItemPrimitive
      data-inset={inset}
      data-variant={variant}
      destructive={variant === "destructive"}
      className={cn(
        "group/dropdown-menu-item relative flex cursor-default items-center gap-1.5 px-3 py-2.5 text-body font-light outline-hidden select-none data-highlighted:bg-muted data-highlighted:text-foreground not-data-[variant=destructive]:data-highlighted:**:text-foreground data-inset:pl-7 data-[variant=destructive]:text-destructive data-[variant=destructive]:data-highlighted:bg-destructive/10 data-[variant=destructive]:data-highlighted:text-destructive dark:data-[variant=destructive]:data-highlighted:bg-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-[variant=destructive]:*:[svg]:text-destructive",
        className,
      )}
      {...props}
    />
  );
}

function ItemIndicator() {
  return (
    <span className="pointer-events-none absolute right-2 flex items-center justify-center">
      <MenuItemIndicatorPrimitive>
        <CheckIcon />
      </MenuItemIndicatorPrimitive>
    </span>
  );
}

function DropdownMenuCheckboxItem({
  className,
  children,
  inset,
  value,
  closeOnSelect = true,
  ...props
}: Omit<ComponentProps<typeof MenuCheckboxItemPrimitive>, "value"> & {
  value?: string;
  inset?: boolean;
}) {
  const fallbackValue = useId();
  return (
    // Closes on select as Radix's did; ui-sdk keeps checkbox items open.
    <MenuCheckboxItemPrimitive
      data-inset={inset}
      value={value ?? fallbackValue}
      closeOnSelect={closeOnSelect}
      className={cn(
        "relative flex cursor-default items-center gap-1.5 py-2 pl-4 pr-8 text-body font-light outline-hidden select-none data-highlighted:bg-muted data-highlighted:text-foreground data-highlighted:**:text-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          <ItemIndicator />
          {typeof children === "function" ? children(state) : children}
        </>
      )}
    </MenuCheckboxItemPrimitive>
  );
}

function DropdownMenuRadioGroup({
  onValueChange,
  ...props
}: Omit<ComponentProps<typeof MenuRadioGroupPrimitive>, "onValueChange"> & {
  onValueChange?: (value: string) => void;
}) {
  return (
    <MenuRadioGroupPrimitive
      onValueChange={(value) => {
        if (typeof value === "string") onValueChange?.(value);
      }}
      {...props}
    />
  );
}

function DropdownMenuRadioItem({
  className,
  children,
  inset,
  closeOnSelect = true,
  ...props
}: ComponentProps<typeof MenuRadioItemPrimitive> & {
  inset?: boolean;
}) {
  return (
    // Closes on select as Radix's did; ui-sdk keeps radio items open.
    <MenuRadioItemPrimitive
      data-inset={inset}
      closeOnSelect={closeOnSelect}
      className={cn(
        "relative flex cursor-default items-center gap-1.5 py-2 pl-4 pr-8 text-body font-light outline-hidden select-none data-highlighted:bg-muted data-highlighted:text-foreground data-highlighted:**:text-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          <ItemIndicator />
          {typeof children === "function" ? children(state) : children}
        </>
      )}
    </MenuRadioItemPrimitive>
  );
}

/**
 * A heading inside the menu, as Radix's label was: a plain element that works
 * anywhere in the content. ui-sdk's MenuGroupLabel throws outside a group.
 */
function DropdownMenuLabel({
  className,
  inset,
  ...props
}: ComponentProps<"div"> & {
  inset?: boolean;
}) {
  return (
    <div
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(
        "px-4 py-2 text-sm font-normal text-muted-foreground data-inset:pl-7",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: ComponentProps<typeof MenuSeparatorPrimitive>) {
  return (
    <MenuSeparatorPrimitive
      className={cn("-mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

function DropdownMenuShortcut({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground group-data-highlighted/dropdown-menu-item:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuSub({
  ...props
}: ComponentProps<typeof MenuSubPrimitive>) {
  return <MenuSubPrimitive {...props} />;
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: ComponentProps<typeof MenuSubTriggerPrimitive> & {
  inset?: boolean;
}) {
  return (
    <MenuSubTriggerPrimitive
      data-inset={inset}
      className={cn(
        "flex cursor-default items-center gap-1.5 px-1.5 py-1 text-body font-light outline-hidden select-none data-highlighted:bg-muted data-highlighted:text-foreground not-data-[variant=destructive]:data-highlighted:**:text-foreground data-inset:pl-7 data-open:bg-muted data-open:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      {(state) => (
        <>
          {typeof children === "function" ? children(state) : children}
          <ChevronRightIcon className="ml-auto" />
        </>
      )}
    </MenuSubTriggerPrimitive>
  );
}

function DropdownMenuSubContent({
  className,
  ...props
}: ComponentProps<typeof MenuSubContentPrimitive>) {
  return (
    <MenuSubContentPrimitive
      className={cn(
        "z-50 min-w-[96px] origin-(--transform-origin) overflow-hidden bg-popover p-1 text-popover-foreground shadow-sm border border-border duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
        className,
      )}
      {...props}
    />
  );
}

export {
  createMenuController as createDropdownMenuController,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
};
