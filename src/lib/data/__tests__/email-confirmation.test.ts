import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  confirm: vi.fn(),
  create: vi.fn(),
  getAccessToken: vi.fn(),
  renewSession: vi.fn(),
  noteBlockedCompanies: vi.fn(),
}));
const { confirm, create, renewSession, noteBlockedCompanies } = mocks;

vi.mock("next/cache", () => ({ updateTag: vi.fn() }));
vi.mock("@/lib/spree", () => ({
  getClient: () => ({
    emailConfirmations: { confirm: mocks.confirm, create: mocks.create },
  }),
  getAccessToken: mocks.getAccessToken,
  getBuyerIpOptions: async () => ({ buyerIp: "203.0.113.7" }),
  getLocaleOptions: async () => ({ locale: "de" }),
  renewSession: mocks.renewSession,
}));
vi.mock("../company-access", () => ({
  noteBlockedCompanies: mocks.noteBlockedCompanies,
}));

import { confirmEmail, requestEmailConfirmation } from "../email-confirmation";

const refusal = (code: string, status: number, headers?: HeadersInit) =>
  new SpreeError(
    { error: { code, message: code } },
    status,
    new Headers(headers),
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("confirmEmail", () => {
  it("confirms for the shopper's address and signs nobody in", async () => {
    expect(await confirmEmail("tok")).toEqual({ success: true });
    expect(confirm).toHaveBeenCalledWith("tok", { buyerIp: "203.0.113.7" });
    expect(renewSession).not.toHaveBeenCalled();
  });

  it("renews the session of a signed-in customer, for their prices", async () => {
    mocks.getAccessToken.mockResolvedValue("jwt");
    await confirmEmail("tok");
    expect(renewSession).toHaveBeenCalledOnce();
    expect(noteBlockedCompanies).toHaveBeenCalledOnce();
  });

  it("says that a link no longer works", async () => {
    mocks.getAccessToken.mockResolvedValue("jwt");
    confirm.mockRejectedValue(refusal("email_confirmation_token_invalid", 422));
    expect(await confirmEmail("old")).toEqual({
      success: false,
      reason: "invalid",
    });
    expect(renewSession).not.toHaveBeenCalled();
  });
});

describe("requestEmailConfirmation", () => {
  it("asks in the shopper's language, for their address", async () => {
    expect(await requestEmailConfirmation("ada@example.com")).toEqual({
      success: true,
    });
    expect(create).toHaveBeenCalledWith(
      { email: "ada@example.com" },
      { buyerIp: "203.0.113.7", locale: "de" },
    );
  });

  it("says how long to wait when asked too often", async () => {
    create.mockRejectedValue(
      refusal("rate_limit_exceeded", 429, { "Retry-After": "3600" }),
    );
    expect(await requestEmailConfirmation("ada@example.com")).toEqual({
      success: false,
      reason: "too_many",
      retryAfterMinutes: 60,
    });
  });
});
