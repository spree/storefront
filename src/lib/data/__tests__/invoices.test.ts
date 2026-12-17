import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClient = {
  orders: {
    invoices: { list: vi.fn() },
    documents: { list: vi.fn() },
    invoiceRequests: { list: vi.fn() },
  },
};

const withAuthRefresh = vi.fn(
  async (fn: (options: unknown) => unknown) => await fn({}),
);

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  withAuthRefresh: (fn: (options: unknown) => unknown) => withAuthRefresh(fn),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { getOrderPaperwork } from "../invoices";

const INVOICE = { id: "invc_1", kind: "invoice" };
const DOCUMENT = { id: "odoc_1", label: "PO 4471" };
const OPEN_REQUEST = { id: "invr_1", status: "open" };

describe("getOrderPaperwork", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockClient.orders.invoices.list.mockResolvedValue({ data: [INVOICE] });
    mockClient.orders.documents.list.mockResolvedValue({ data: [DOCUMENT] });
    mockClient.orders.invoiceRequests.list.mockResolvedValue({
      data: [OPEN_REQUEST],
    });
  });

  it("returns every list and the open request", async () => {
    expect(await getOrderPaperwork("or_1")).toEqual({
      invoices: [INVOICE],
      documents: [DOCUMENT],
      openRequest: OPEN_REQUEST,
      canRequestInvoice: true,
    });
  });

  // A failing request list must not hide invoices the buyer already has.
  it("keeps invoices and documents when the requests fail", async () => {
    mockClient.orders.invoiceRequests.list.mockRejectedValue(
      new SpreeError({ error: { code: "forbidden", message: "no" } }, 403),
    );

    expect(await getOrderPaperwork("or_1")).toEqual({
      invoices: [INVOICE],
      documents: [DOCUMENT],
      openRequest: null,
      canRequestInvoice: false,
    });
  });

  // Without the invoice list the page can't tell whether one exists.
  it("offers no request when the invoices fail", async () => {
    mockClient.orders.invoices.list.mockRejectedValue(new Error("boom"));

    const paperwork = await getOrderPaperwork("or_1");
    expect(paperwork?.documents).toEqual([DOCUMENT]);
    expect(paperwork?.canRequestInvoice).toBe(false);
  });

  it("leaves the section out when neither list loads", async () => {
    mockClient.orders.invoices.list.mockRejectedValue(new Error("boom"));
    mockClient.orders.documents.list.mockRejectedValue(new Error("boom"));

    expect(await getOrderPaperwork("or_1")).toBeNull();
  });

  // withAuthRefresh renews the token only when the 401 reaches it.
  it("passes an expired token on to withAuthRefresh", async () => {
    const expired = new SpreeError(
      { error: { code: "unauthorized", message: "expired" } },
      401,
    );
    mockClient.orders.documents.list.mockRejectedValue(expired);
    let thrown: unknown;
    withAuthRefresh.mockImplementationOnce(async (fn) => {
      try {
        return await fn({});
      } catch (error) {
        thrown = error;
        throw error;
      }
    });

    expect(await getOrderPaperwork("or_1")).toBeNull();
    expect(thrown).toBe(expired);
  });
});
