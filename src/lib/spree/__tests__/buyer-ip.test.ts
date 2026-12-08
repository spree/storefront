import { beforeEach, describe, expect, it, vi } from "vitest";

const mockHeaders = new Headers();

vi.mock("next/headers", () => ({ headers: async () => mockHeaders }));

import { getBuyerIp, getBuyerIpOptions } from "../buyer-ip";

describe("getBuyerIp", () => {
  beforeEach(() => {
    mockHeaders.delete("x-forwarded-for");
    mockHeaders.delete("x-real-ip");
  });

  it("reads the address the host's proxy forwarded", async () => {
    mockHeaders.set("x-forwarded-for", "203.0.113.7");
    expect(await getBuyerIp()).toBe("203.0.113.7");
  });

  it("takes the last entry, which the nearest proxy appended", async () => {
    mockHeaders.set("x-forwarded-for", "10.0.0.1, 203.0.113.7");
    expect(await getBuyerIp()).toBe("203.0.113.7");
  });

  it("accepts an IPv6 address", async () => {
    mockHeaders.set("x-forwarded-for", "2001:db8::1");
    expect(await getBuyerIp()).toBe("2001:db8::1");
  });

  it("falls back to x-real-ip", async () => {
    mockHeaders.set("x-real-ip", "198.51.100.4");
    expect(await getBuyerIp()).toBe("198.51.100.4");
  });

  it("leaves out anything that is not a single IP address", async () => {
    for (const value of ["203.0.113.7:443", "unknown", ""]) {
      mockHeaders.set("x-forwarded-for", value);
      expect(await getBuyerIp()).toBeUndefined();
    }
  });

  it("returns no option without an address", async () => {
    expect(await getBuyerIpOptions()).toEqual({});

    mockHeaders.set("x-forwarded-for", "203.0.113.7");
    expect(await getBuyerIpOptions()).toEqual({ buyerIp: "203.0.113.7" });
  });
});
