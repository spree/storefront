import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  register: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    register: mocks.register,
    isAuthenticated: false,
    loading: false,
  }),
}));

import RegisterPage from "./page";

function fillForm() {
  fireEvent.change(screen.getByLabelText("firstName"), {
    target: { value: "Jane" },
  });
  fireEvent.change(screen.getByLabelText("lastName"), {
    target: { value: "Doe" },
  });
  fireEvent.change(screen.getByLabelText("email"), {
    target: { value: "jane@example.com" },
  });
  fireEvent.change(screen.getByLabelText("password"), {
    target: { value: "secret123" },
  });
  fireEvent.change(screen.getByLabelText("confirmPassword"), {
    target: { value: "secret123" },
  });
}

function submit() {
  fireEvent.click(screen.getByRole("button", { name: "createAccount" }));
}

describe("RegisterPage", () => {
  const originalScrollIntoView = Element.prototype.scrollIntoView;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.register.mockResolvedValue({ success: true });
    Element.prototype.scrollIntoView = vi.fn();
    // Radix Checkbox measures itself; jsdom has no ResizeObserver.
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    Element.prototype.scrollIntoView = originalScrollIntoView;
    vi.unstubAllGlobals();
  });

  it("does not create the account until the policy box is ticked", async () => {
    render(<RegisterPage />);
    fillForm();
    submit();

    expect(
      await screen.findByText("policyConsentRequired"),
    ).toBeInTheDocument();
    expect(mocks.register).not.toHaveBeenCalled();
  });

  it("sends terms_of_service when the policy box is ticked", async () => {
    render(<RegisterPage />);
    fillForm();
    fireEvent.click(screen.getByRole("checkbox"));
    submit();

    await waitFor(() => expect(mocks.register).toHaveBeenCalledOnce());
    expect(mocks.register).toHaveBeenCalledWith({
      email: "jane@example.com",
      password: "secret123",
      password_confirmation: "secret123",
      first_name: "Jane",
      last_name: "Doe",
      terms_of_service: true,
    });
  });
});
