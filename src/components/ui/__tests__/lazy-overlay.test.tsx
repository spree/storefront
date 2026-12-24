import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentType, lazy, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { LazyOverlay } from "@/components/ui/lazy-overlay";

type OverlayProps = { open: boolean };

function LoadedOverlay({ open }: OverlayProps) {
  return open ? "Overlay open" : null;
}

function Harness({
  Overlay,
  onOuterEscape,
}: {
  Overlay: ComponentType<OverlayProps>;
  onOuterEscape: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div role="none" onKeyDown={onOuterEscape}>
      <button type="button" onClick={() => setOpen(!open)}>
        Open
      </button>
      <LazyOverlay needed={open} onCancel={() => setOpen(false)}>
        <Overlay open={open} />
      </LazyOverlay>
      <output>{open ? "wanted" : "not wanted"}</output>
    </div>
  );
}

function setup() {
  let arrive = (): void => {};
  const load = vi.fn(
    () =>
      new Promise<{ default: ComponentType<OverlayProps> }>((resolve) => {
        arrive = () => resolve({ default: LoadedOverlay });
      }),
  );
  const onOuterEscape = vi.fn();
  render(<Harness Overlay={lazy(load)} onOuterEscape={onOuterEscape} />);
  return { load, onOuterEscape, arrive: () => arrive() };
}

describe("LazyOverlay", () => {
  it("loads nothing until needed, and keeps the button in place meanwhile", async () => {
    const { load, arrive } = setup();
    expect(load).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button"));
    expect(load).toHaveBeenCalledOnce();
    expect(screen.getByRole("button")).toHaveFocus();

    arrive();
    expect(await screen.findByText("Overlay open")).toBeInTheDocument();
  });

  it("stays closed when Escape is pressed before the code arrives", async () => {
    const { arrive, onOuterEscape } = setup();
    await userEvent.click(screen.getByRole("button"));

    await userEvent.keyboard("{Escape}");
    expect(screen.getByText("not wanted")).toBeInTheDocument();
    expect(onOuterEscape).not.toHaveBeenCalled();

    arrive();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("Overlay open")).not.toBeInTheDocument();
  });

  it("leaves Escape to the overlay once it has loaded", async () => {
    const { arrive } = setup();
    await userEvent.click(screen.getByRole("button"));
    arrive();
    await screen.findByText("Overlay open");

    await userEvent.keyboard("{Escape}");

    expect(screen.getByText("wanted")).toBeInTheDocument();
  });
});
