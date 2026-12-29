import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  search: { value: "" },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
  useSearchParams: () => new URLSearchParams(mocks.search.value),
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ login: mocks.login }),
}));

import { WholesaleSignInWall } from "./WholesaleSignInWall";

function signIn(): void {
  fireEvent.change(screen.getByLabelText("email"), {
    target: { value: "buyer@example.com" },
  });
  fireEvent.change(screen.getByLabelText("password"), {
    target: { value: "secret123" },
  });
  fireEvent.click(screen.getByRole("button", { name: "signInWall.submit" }));
}

describe("WholesaleSignInWall", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.search.value = "";
    mocks.login.mockResolvedValue({ success: true });
  });

  it.each([
    ["the page the buyer came from", "/us/en/wholesale/cart?a=1"],
    ["the portal home by default", null],
    ["the portal home instead of another site", "https://evil.example/x"],
  ])("returns to %s after signing in", async (_, redirect) => {
    if (redirect) {
      mocks.search.value = new URLSearchParams({ redirect }).toString();
    }
    render(<WholesaleSignInWall basePath="/us/en" />);
    signIn();

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith(
        redirect?.startsWith("/") ? redirect : "/us/en/wholesale",
      ),
    );
    expect(mocks.login).toHaveBeenCalledWith("buyer@example.com", "secret123");
    expect(mocks.refresh).toHaveBeenCalledOnce();
  });

  it("shows why sign-in failed and stays on the page", async () => {
    mocks.login.mockResolvedValue({ success: false });
    render(<WholesaleSignInWall basePath="/us/en" />);
    signIn();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "invalidCredentials",
    );
    expect(mocks.push).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "signInWall.submit" }),
    ).toBeEnabled();
  });

  it("keeps the wholesale label and the apply and forgot-password links", () => {
    render(<WholesaleSignInWall basePath="/us/en" />);

    expect(screen.getByText("badge")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "signInWall.applyLink" }),
    ).toHaveAttribute("href", "/us/en/wholesale/apply");
    expect(
      screen.getByRole("link", { name: "forgotPassword" }),
    ).toHaveAttribute("href", "/us/en/account/forgot-password");
  });

  it("says the portal is gated only on a login_required channel", () => {
    const { rerender } = render(
      <WholesaleSignInWall
        basePath="/us/en"
        storefrontAccess="prices_hidden"
      />,
    );
    expect(
      screen.queryByText("signInWall.gatedNotice"),
    ).not.toBeInTheDocument();

    rerender(
      <WholesaleSignInWall
        basePath="/us/en"
        storefrontAccess="login_required"
      />,
    );
    expect(screen.getByText("signInWall.gatedNotice")).toBeInTheDocument();
  });
});
