import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  user: null as { email: string } | null,
  refreshUser: vi.fn(),
  confirmEmail: vi.fn(),
  request: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}:${Object.values(values).join(",")}` : key,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/us/en/account/confirm-email",
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: mocks.user,
    loading: false,
    refreshUser: mocks.refreshUser,
  }),
}));
vi.mock("@/lib/data/email-confirmation", () => ({
  confirmEmail: mocks.confirmEmail,
  requestEmailConfirmation: mocks.request,
}));

import { ConfirmEmail } from "../ConfirmEmail";

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.user = null;
  mocks.confirmEmail.mockResolvedValue({ success: true });
  mocks.request.mockResolvedValue({ success: true });
});

it("confirms only when the button is pressed, then offers to sign in", async () => {
  render(<ConfirmEmail token="tok" />);
  expect(mocks.confirmEmail).not.toHaveBeenCalled();

  press("confirm");
  expect(await screen.findByText("confirmedTitle")).toBeInTheDocument();
  expect(mocks.confirmEmail).toHaveBeenCalledExactlyOnceWith("tok");
  expect(screen.getByRole("link", { name: "signIn" })).toHaveAttribute(
    "href",
    "/us/en/account",
  );
});

it("leads on to the company someone has yet to register", async () => {
  render(<ConfirmEmail token="tok" companyNext />);
  press("confirm");
  expect(await screen.findByText("confirmedCompanyNext")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "signIn" })).toHaveAttribute(
    "href",
    `/us/en/account?redirect=${encodeURIComponent("/us/en/account/company/register")}`,
  );
});

it("reads the session again for a signed-in customer", async () => {
  mocks.user = { email: "ada@example.com" };
  render(<ConfirmEmail token="tok" />);
  press("confirm");
  expect(await screen.findByRole("link", { name: "goToAccount" })).toBeTruthy();
  await waitFor(() => expect(mocks.refreshUser).toHaveBeenCalledOnce());
});

it("offers another link when this one no longer works", async () => {
  mocks.confirmEmail.mockResolvedValue({ success: false, reason: "invalid" });
  render(<ConfirmEmail token="old" />);
  press("confirm");
  expect(await screen.findByText("invalidTitle")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("email"), {
    target: { value: "ada@example.com" },
  });
  press("send");
  expect(
    await screen.findByText("requested:ada@example.com"),
  ).toBeInTheDocument();
  expect(mocks.request).toHaveBeenCalledWith("ada@example.com");
});

it("keeps the button after a failure that says nothing about the link", async () => {
  mocks.confirmEmail.mockRejectedValue(new Error("offline"));
  render(<ConfirmEmail token="tok" />);
  press("confirm");
  expect(await screen.findByRole("alert")).toHaveTextContent("failed");
  // The error can show just before the pending state ends.
  expect(await screen.findByRole("button", { name: "confirm" })).toBeEnabled();
});
