import { act, render, waitFor } from "@testing-library/react";
import { Activity } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { replace, refreshUser } = vi.hoisted(() => ({
  replace: vi.fn(),
  refreshUser: vi.fn(),
}));

vi.mock("next/navigation", () => {
  const router = { replace, push: vi.fn() };
  return {
    useRouter: () => router,
    usePathname: () => "/us/en/account",
    useSearchParams: () =>
      new URLSearchParams({ redirect: "/us/en/products/tee" }),
  };
});
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    login: vi.fn(),
    refreshUser,
    isAuthenticated: true,
    loading: false,
  }),
}));
vi.mock("@/contexts/StoreContext", () => ({
  useStore: () => ({ companyRegistration: false }),
}));
vi.mock("@/components/account/AccountShell", () => ({
  AccountShell: () => null,
}));

import { AccountPageContent } from "./AccountPageContent";

describe("AccountPageContent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renews the session before it sends a customer back, once", async () => {
    let renewed = (): void => {};
    refreshUser.mockReturnValue(
      new Promise<boolean>((resolve) => {
        renewed = () => resolve(true);
      }),
    );
    const page = <AccountPageContent companyEntry={Promise.resolve(null)} />;
    const { rerender } = render(page);

    expect(refreshUser).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();

    renewed();
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/us/en/products/tee"),
    );
    rerender(<AccountPageContent companyEntry={Promise.resolve(null)} />);
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it("stays out of the way of a customer who left meanwhile", async () => {
    let renewed = (): void => {};
    const renewal = new Promise<boolean>((resolve) => {
      renewed = () => resolve(true);
    });
    refreshUser.mockReturnValue(renewal);
    const { unmount } = render(
      <AccountPageContent companyEntry={Promise.resolve(null)} />,
    );

    unmount();
    renewed();
    await renewal;
    expect(replace).not.toHaveBeenCalled();
  });

  it("keeps a customer here whose session could not be renewed", async () => {
    refreshUser.mockResolvedValue(false);
    render(<AccountPageContent companyEntry={Promise.resolve(null)} />);

    await act(async () => {});
    expect(refreshUser).toHaveBeenCalledTimes(1);
    expect(replace).not.toHaveBeenCalled();
  });

  it("sends a customer on again on a later visit, though Next.js kept the page", async () => {
    refreshUser.mockResolvedValue(true);
    const visit = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <AccountPageContent companyEntry={Promise.resolve(null)} />
      </Activity>
    );
    const { rerender } = render(visit("visible"));
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));

    rerender(visit("hidden"));
    rerender(visit("visible"));

    await waitFor(() => expect(replace).toHaveBeenCalledTimes(2));
    expect(refreshUser).toHaveBeenCalledTimes(2);
  });
});
