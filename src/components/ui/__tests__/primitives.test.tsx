import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { settle } from "@ui-sdk/core/testing";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CountrySelect } from "@/components/ui/country-select";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

function Cart() {
  const [open, setOpen] = useState(true);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent onEscapeKeyDown={(event) => event.preventDefault()}>
        <SheetTitle>Cart</SheetTitle>
      </SheetContent>
    </Sheet>
  );
}

function Drawer({
  onEscapeKeyDown,
}: {
  onEscapeKeyDown: (event: KeyboardEvent) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent onEscapeKeyDown={onEscapeKeyDown}>
        <SheetTitle>Cart</SheetTitle>
      </SheetContent>
    </Sheet>
  );
}

function Delivery() {
  const [value, setValue] = useState("standard");
  return (
    <RadioGroup aria-label="Delivery" value={value} onValueChange={setValue}>
      <label>
        <RadioGroupItem value="standard" />
        Standard
      </label>
      <label>
        <RadioGroupItem value="express" />
        Express
      </label>
    </RadioGroup>
  );
}

async function flush() {
  await act(async () => {
    await settle();
  });
}

describe("Button", () => {
  it("renders its child element with asChild", () => {
    render(
      <Button asChild variant="outline">
        <a href="/cart">Cart</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Cart" });
    expect(link).toHaveAttribute("href", "/cart");
    expect(link).toHaveAttribute("data-variant", "outline");
    expect(link.className).toContain("border-foreground");
  });

  it("defaults to type=button", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute(
      "type",
      "button",
    );
  });
});

describe("Dialog", () => {
  it("leaves focus alone when onCloseAutoFocus prevents it", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent onCloseAutoFocus={(event) => event.preventDefault()}>
          <DialogTitle>Notice</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    const trigger = screen.getByRole("button", { name: "Open" });
    await user.click(trigger);
    await flush();
    await user.keyboard("{Escape}");
    await flush();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trigger).not.toHaveFocus();
  });

  it("opens, closes with Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>Edit address</DialogTrigger>
        <DialogContent>
          <DialogTitle>Edit</DialogTitle>
          <input aria-label="City" />
        </DialogContent>
      </Dialog>,
    );

    const trigger = screen.getByRole("button", { name: "Edit address" });
    await user.click(trigger);
    await flush();
    const dialog = screen.getByRole("dialog", { name: "Edit" });
    expect(dialog).toHaveAttribute("data-open");
    expect(dialog).toContainElement(document.activeElement as HTMLElement);

    await user.keyboard("{Escape}");
    await flush();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trigger).toHaveFocus();
  });

  it("closes from its close button", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Dialog defaultOpen onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Notice</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    await flush();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything());
  });
});

describe("Sheet", () => {
  it("closes with Escape when onEscapeKeyDown lets it through", async () => {
    const user = userEvent.setup();
    const onEscapeKeyDown = vi.fn();
    render(<Drawer onEscapeKeyDown={onEscapeKeyDown} />);
    await flush();
    await user.keyboard("{Escape}");
    await flush();
    expect(onEscapeKeyDown).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("stays open when onEscapeKeyDown prevents the Escape", async () => {
    const user = userEvent.setup();
    render(<Cart />);
    await flush();
    await user.keyboard("{Escape}");
    await flush();
    expect(screen.getByRole("dialog", { name: "Cart" })).toBeInTheDocument();
  });
});

describe("AlertDialog", () => {
  it("runs the action and closes", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    render(
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">Delete</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>Delete this address?</AlertDialogTitle>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onDelete}>Remove</AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>,
    );

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await flush();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove" }));
    await flush();
    expect(onDelete).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });
});

describe("DropdownMenu", () => {
  it("moves through radio items with the keyboard and selects one", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Sort</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuRadioGroup
            aria-label="Sort by"
            value="newest"
            onValueChange={onValueChange}
          >
            <DropdownMenuRadioItem value="newest">Newest</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="price">Price</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>,
    );

    const trigger = screen.getByRole("button", { name: "Sort" });
    trigger.focus();
    await user.keyboard("{Enter}");
    await flush();
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("menuitemradio", { name: "Newest" }),
    ).toHaveAttribute("aria-checked", "true");

    await user.keyboard("{ArrowDown}");
    await flush();
    expect(
      screen.getByRole("menuitemradio", { name: "Price" }),
    ).toHaveAttribute("data-highlighted");
    await user.keyboard("{Enter}");
    expect(onValueChange).toHaveBeenCalledWith("price");
  });

  it("runs an item's onSelect", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Account</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={onSelect}>Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await user.click(screen.getByRole("button", { name: "Account" }));
    await flush();
    await user.click(screen.getByRole("menuitem", { name: "Sign out" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

describe("CountrySelect", () => {
  const options = [
    { code: "US", label: "United States" },
    { code: "DE", label: "Germany" },
  ];

  it("shows the selected country and reports a new choice", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <>
        <Label htmlFor="country">Country</Label>
        <CountrySelect
          id="country"
          value="us"
          options={options}
          onValueChange={onValueChange}
        />
      </>,
    );

    const trigger = screen.getByRole("combobox", { name: "Country" });
    expect(trigger).toHaveTextContent("United States");
    await user.click(trigger);
    await flush();
    await user.click(screen.getByRole("option", { name: "Germany" }));
    expect(onValueChange).toHaveBeenCalledWith("DE");
  });
});

describe("Checkbox", () => {
  it("toggles and reports its state", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(
      <Label>
        <Checkbox onCheckedChange={onCheckedChange} />
        Subscribe
      </Label>,
    );
    const checkbox = screen.getByRole("checkbox", { name: "Subscribe" });
    await user.click(screen.getByText("Subscribe"));
    expect(checkbox).toHaveAttribute("aria-checked", "true");
    expect(checkbox).toHaveAttribute("data-checked");
    expect(onCheckedChange).toHaveBeenCalledWith(true, expect.anything());
  });
});

describe("RadioGroup", () => {
  it("selects with a click and moves with arrow keys", async () => {
    const user = userEvent.setup();
    render(<Delivery />);

    const standard = screen.getByRole("radio", { name: "Standard" });
    const express = screen.getByRole("radio", { name: "Express" });
    expect(standard).toHaveAttribute("aria-checked", "true");

    await user.click(express);
    expect(express).toHaveAttribute("aria-checked", "true");
    expect(express).toHaveAttribute("data-checked");

    await user.keyboard("{ArrowUp}");
    expect(standard).toHaveAttribute("aria-checked", "true");
    expect(standard).toHaveFocus();
  });
});
