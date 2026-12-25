import { render } from "@testing-library/react";
import { useRouter } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ForgetPageOnLeave } from "@/components/navigation/ForgetPageOnLeave";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

describe("ForgetPageOnLeave", () => {
  const refresh = vi.fn();

  beforeEach(() => {
    refresh.mockClear();
    vi.mocked(useRouter).mockReturnValue({ refresh } as never);
  });

  it("clears the client router cache only when the shopper leaves", () => {
    const { rerender, unmount } = render(<ForgetPageOnLeave />);
    rerender(<ForgetPageOnLeave />);
    expect(refresh).not.toHaveBeenCalled();

    unmount();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
