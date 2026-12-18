import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClient = {
  newsletterSubscribers: {
    create: vi.fn(),
  },
};
const mockGetLiveAccessToken = vi.fn();

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  getBuyerIpOptions: async () => ({ buyerIp: "203.0.113.7" }),
  getLiveAccessToken: () => mockGetLiveAccessToken(),
}));

import { subscribeToNewsletter } from "../newsletter";

describe("subscribeToNewsletter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("subscribes a guest's trimmed email address", async () => {
    mockGetLiveAccessToken.mockResolvedValue(undefined);
    mockClient.newsletterSubscribers.create.mockResolvedValue({
      verified: false,
    });

    await expect(subscribeToNewsletter("  a@example.com ")).resolves.toEqual({
      success: true,
      verified: false,
    });
    expect(mockClient.newsletterSubscribers.create).toHaveBeenCalledWith(
      { email: "a@example.com" },
      { buyerIp: "203.0.113.7" },
    );
  });

  it("links the subscription to a signed-in customer", async () => {
    mockGetLiveAccessToken.mockResolvedValue("jwt");
    mockClient.newsletterSubscribers.create.mockResolvedValue({
      verified: true,
    });

    await expect(subscribeToNewsletter("a@example.com")).resolves.toEqual({
      success: true,
      verified: true,
    });
    expect(mockClient.newsletterSubscribers.create).toHaveBeenCalledWith(
      { email: "a@example.com" },
      { buyerIp: "203.0.113.7", token: "jwt" },
    );
  });

  it("rejects an address that is not an email without calling Spree", async () => {
    await expect(subscribeToNewsletter("nope")).resolves.toEqual({
      success: false,
      error: "invalid_email",
    });
    expect(mockClient.newsletterSubscribers.create).not.toHaveBeenCalled();
  });

  it("reports a failed request", async () => {
    mockGetLiveAccessToken.mockResolvedValue(undefined);
    mockClient.newsletterSubscribers.create.mockRejectedValue(
      new Error("boom"),
    );

    await expect(subscribeToNewsletter("a@example.com")).resolves.toEqual({
      success: false,
      error: "failed",
    });
  });
});
