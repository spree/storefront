import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ComponentType, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { LazyOverlay } from "@/components/ui/lazy-overlay";

type OverlayProps = { open: boolean };

function LoadedOverlay({ open }: OverlayProps) {
  return open ? "Overlay open" : null;
}

function Harness({
  load,
  onOuterEscape,
  preload = false,
}: {
  load: () => Promise<ComponentType<OverlayProps>>;
  onOuterEscape: () => void;
  preload?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div role="none" onKeyDown={onOuterEscape}>
      <button type="button" onClick={() => setOpen(!open)}>
        Open
      </button>
      <button type="button">Elsewhere</button>
      <LazyOverlay
        load={load}
        open={open}
        preload={preload}
        onCancel={() => setOpen(false)}
      >
        {(Overlay) => <Overlay open={open} />}
      </LazyOverlay>
      <output>{open ? "wanted" : "not wanted"}</output>
    </div>
  );
}

function setup() {
  let arrive = (): void => {};
  let fail = (): void => {};
  const load = vi.fn(
    () =>
      new Promise<ComponentType<OverlayProps>>((resolve, reject) => {
        arrive = () => resolve(LoadedOverlay);
        fail = () => reject(new Error("Failed to load chunk"));
      }),
  );
  const onOuterEscape = vi.fn();
  render(<Harness load={load} onOuterEscape={onOuterEscape} />);
  return {
    load,
    onOuterEscape,
    arrive: () => arrive(),
    fail: () => fail(),
  };
}

const openButton = () => screen.getByRole("button", { name: "Open" });

describe("LazyOverlay", () => {
  it("loads nothing until needed, and keeps the button in place meanwhile", async () => {
    const { load, arrive } = setup();
    expect(load).not.toHaveBeenCalled();

    await userEvent.click(openButton());
    expect(load).toHaveBeenCalledOnce();
    expect(openButton()).toHaveFocus();

    arrive();
    expect(await screen.findByText("Overlay open")).toBeInTheDocument();
  });

  it("stays closed when Escape is pressed before the code arrives", async () => {
    const { arrive, onOuterEscape } = setup();
    await userEvent.click(openButton());

    await userEvent.keyboard("{Escape}");
    expect(screen.getByText("not wanted")).toBeInTheDocument();
    expect(onOuterEscape).not.toHaveBeenCalled();

    arrive();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("Overlay open")).not.toBeInTheDocument();
  });

  it("leaves Escape to the overlay once it has loaded", async () => {
    const { arrive } = setup();
    await userEvent.click(openButton());
    arrive();
    await screen.findByText("Overlay open");

    await userEvent.keyboard("{Escape}");

    expect(screen.getByText("wanted")).toBeInTheDocument();
  });

  it("cancels but shares Escape once focus has moved elsewhere", async () => {
    const { onOuterEscape } = setup();
    await userEvent.click(openButton());
    screen.getByRole("button", { name: "Elsewhere" }).focus();

    await userEvent.keyboard("{Escape}");

    expect(screen.getByText("not wanted")).toBeInTheDocument();
    expect(onOuterEscape).toHaveBeenCalledOnce();
  });

  it("leaves Escape alone when another control uses it", async () => {
    setup();
    await userEvent.click(openButton());
    const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
    elsewhere.focus();
    elsewhere.addEventListener("keydown", (event) => event.preventDefault());

    await userEvent.keyboard("{Escape}");

    expect(screen.getByText("wanted")).toBeInTheDocument();
  });

  it.each([
    ["starts editing a field", <input key="field" aria-label="Target" />],
    [
      "moves into another dialog",
      <div key="dialog" role="dialog" aria-label="Cart">
        <button type="button">Target</button>
      </div>,
    ],
  ])("is called off when the shopper %s", async (_, elsewhere) => {
    const { arrive } = setup();
    render(elsewhere);
    await userEvent.click(openButton());

    await userEvent.click(
      screen.queryByRole("textbox") ??
        screen.getByRole("button", { name: "Target" }),
    );

    expect(screen.getByText("not wanted")).toBeInTheDocument();
    arrive();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByText("Overlay open")).not.toBeInTheDocument();
  });

  it("stays wanted while focus moves around its button's own dialog", async () => {
    const load = () => new Promise<ComponentType<OverlayProps>>(() => {});
    render(
      <div role="dialog" aria-label="Filters">
        <Harness load={load} onOuterEscape={() => {}} />
      </div>,
    );
    await userEvent.click(openButton());

    screen.getByRole("button", { name: "Elsewhere" }).focus();

    expect(screen.getByText("wanted")).toBeInTheDocument();
  });

  it("closes when the code fails to load, and retries on the next open", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { load, fail, arrive } = setup();
    await userEvent.click(openButton());

    fail();
    expect(await screen.findByText("not wanted")).toBeInTheDocument();
    expect(openButton()).toHaveFocus();
    expect(load).toHaveBeenCalledOnce();

    await userEvent.click(openButton());
    expect(load).toHaveBeenCalledTimes(2);
    arrive();
    expect(await screen.findByText("Overlay open")).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it("opens after a failure while the overlay is still being preloaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let fail = (): void => {};
    const load = vi
      .fn<() => Promise<ComponentType<OverlayProps>>>()
      .mockReturnValueOnce(
        new Promise((_, reject) => {
          fail = () => reject(new Error("Failed to load chunk"));
        }),
      )
      .mockResolvedValue(LoadedOverlay);
    render(<Harness load={load} onOuterEscape={() => {}} preload />);
    await userEvent.click(openButton());
    fail();
    expect(await screen.findByText("not wanted")).toBeInTheDocument();

    await userEvent.click(openButton());

    expect(await screen.findByText("Overlay open")).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it("gives Escape to the newest of two pending overlays", async () => {
    const load = () => new Promise<ComponentType<OverlayProps>>(() => {});
    const cancelOlder = vi.fn();
    const cancelNewer = vi.fn();
    const overlays = (newerOpen: boolean) => (
      <>
        <LazyOverlay load={load} open={newerOpen} onCancel={cancelNewer}>
          {(Overlay) => <Overlay open />}
        </LazyOverlay>
        <LazyOverlay load={load} open onCancel={cancelOlder}>
          {(Overlay) => <Overlay open />}
        </LazyOverlay>
      </>
    );
    const { rerender } = render(overlays(false));
    rerender(overlays(true));

    await userEvent.keyboard("{Escape}");
    expect(cancelNewer).toHaveBeenCalledOnce();
    expect(cancelOlder).not.toHaveBeenCalled();

    rerender(overlays(false));
    await userEvent.keyboard("{Escape}");
    expect(cancelOlder).toHaveBeenCalledOnce();
  });
});
