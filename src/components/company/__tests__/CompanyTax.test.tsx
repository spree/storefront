import type { Company, Country, TaxExemptionCertificate } from "@spree/sdk";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  set: vi.fn(),
  send: vi.fn(),
  success: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));
vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: mocks.success },
}));
vi.mock("@/lib/data/countries", () => ({ getCountry: vi.fn() }));
vi.mock("@/lib/data/companies", () => ({
  setCompanyTaxNumber: mocks.set,
  removeCompanyTaxNumber: vi.fn(),
  sendExemptionCertificate: mocks.send,
  withdrawExemptionCertificate: vi.fn(),
}));

import { getCountry } from "@/lib/data/countries";
import { ExemptionCertificates } from "../ExemptionCertificates";
import { TaxNumbers } from "../TaxNumbers";

const company = {
  id: "comp_1",
  name: "Acme",
  kind: "company",
  status: "active",
  ancestors: [],
  permissions: ["write_company_profile"],
} as unknown as Company;
const reader = { ...company, permissions: ["read_company_profile"] } as Company;
const kinds = [
  { kind: "eu_vat", name: "EU VAT" },
  { kind: "gb_vat", name: "UK VAT" },
];
const vat = { id: "tax_1", kind: "eu_vat", value: "DE123456789" };

beforeEach(() => vi.clearAllMocks());

describe("TaxNumbers", () => {
  it("offers only the kinds the company has no number of", async () => {
    mocks.set.mockResolvedValue({
      success: false,
      reason: "invalid",
      error: "Value is invalid",
    });
    render(
      <TaxNumbers
        company={company}
        numbers={[vat]}
        kinds={kinds}
        country="us"
      />,
    );
    expect(
      screen.queryByRole("option", { name: "EU VAT" }),
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("number"), {
      target: { value: " GB1 " },
    });
    fireEvent.click(screen.getByRole("button", { name: "addNumber" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Value is invalid",
    );
    expect(mocks.set).toHaveBeenCalledWith("comp_1", {
      kind: "gb_vat",
      value: "GB1",
    });
  });

  it("changes a number in place", async () => {
    mocks.set.mockResolvedValue({ success: true, data: vat });
    render(
      <TaxNumbers
        company={company}
        numbers={[vat]}
        kinds={kinds}
        country="us"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "changeNumberNamed" }));
    fireEvent.change(screen.getByLabelText("EU VAT"), {
      target: { value: "DE987654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: "save" }));

    await waitFor(() =>
      expect(screen.queryByLabelText("EU VAT")).not.toBeInTheDocument(),
    );
    expect(mocks.set).toHaveBeenCalledWith("comp_1", {
      kind: "eu_vat",
      value: "DE987654321",
    });
  });

  it("only lists them for a role that may not change them", () => {
    render(
      <TaxNumbers
        company={reader}
        numbers={[vat]}
        kinds={kinds}
        country="us"
      />,
    );
    expect(screen.getByText("DE123456789")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("ExemptionCertificates", () => {
  const certificate = {
    id: "cert_1",
    certificate_number: "TX-1",
    status: "pending",
    active: false,
    lapsed: false,
    withdrawable: true,
    country_code: "US",
    state_code: "CA",
    expires_at: "2027-12-31T23:59:59-08:00",
    tax_exemption_reason_name: "Resale",
    document_filename: "form.pdf",
    document_url: "/api/v3/store/…",
  } as TaxExemptionCertificate;
  const show = (shown: Company, reasons = [{ id: "txr_1", name: "Resale" }]) =>
    render(
      <ExemptionCertificates
        company={shown}
        certificates={[certificate]}
        reasons={reasons}
        countries={
          [
            { iso: "US", name: "United States" },
            { iso: "CA", name: "Canada" },
          ] as Country[]
        }
        country="us"
      />,
    );

  it("gives a role that may only look neither the document nor a way to withdraw", () => {
    show(reader);
    expect(screen.getByText("states.waiting.label")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("asks for none while the store has no reasons", () => {
    show(company, []);
    expect(screen.getByText("noReasons")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "addCertificate" }),
    ).not.toBeInTheDocument();
  });

  it("offers no state of the country picked before while the next one's load", async () => {
    vi.mocked(getCountry).mockImplementation((code) =>
      code === "US"
        ? Promise.resolve({
            states: [{ abbr: "NY", name: "New York" }],
          } as Country)
        : new Promise(() => {}),
    );
    show(company);
    fireEvent.click(screen.getByRole("button", { name: "addCertificate" }));
    const country = screen.getByLabelText("country");

    fireEvent.change(country, { target: { value: "US" } });
    expect(
      await screen.findByRole("option", { name: "New York" }),
    ).toBeInTheDocument();
    fireEvent.change(country, { target: { value: "CA" } });
    expect(screen.queryByLabelText("state")).not.toBeInTheDocument();
  });

  it("sends a date still being typed, and refuses one that is no date", async () => {
    mocks.send.mockResolvedValue({ success: true, data: certificate });
    show(company);
    fireEvent.click(screen.getByRole("button", { name: "addCertificate" }));
    const input = screen.getByLabelText("validUntil") as HTMLInputElement;
    const form = input.closest("form") as HTMLFormElement;

    act(() => input.focus());
    fireEvent.change(input, { target: { value: "soon" } });
    fireEvent.submit(form);
    expect(await screen.findByRole("alert")).toHaveTextContent("invalidDate");
    expect(mocks.send).not.toHaveBeenCalled();

    act(() => input.focus());
    fireEvent.change(input, { target: { value: "12/31/2027" } });
    fireEvent.submit(form);
    await waitFor(() => expect(mocks.send).toHaveBeenCalled());
    expect(mocks.send.mock.calls[0][1].get("expires_at")).toBe("2027-12-31");
  });

  it("refuses a file too large for the server before sending it", async () => {
    mocks.send.mockResolvedValue({ success: true, data: certificate });
    show(company);
    fireEvent.click(screen.getByRole("button", { name: "addCertificate" }));
    fireEvent.change(screen.getByLabelText("certificateNumber"), {
      target: { value: "TX-2" },
    });
    fireEvent.change(screen.getByLabelText("reason"), {
      target: { value: "txr_1" },
    });
    const file = new File(["x"], "form.pdf", { type: "application/pdf" });
    Object.defineProperty(file, "size", { value: 5 * 1024 * 1024 });
    const input = screen.getByLabelText("document");
    const form = input.closest("form") as HTMLFormElement;
    const entries = vi
      .spyOn(FormData.prototype, "get")
      .mockImplementation(() => file);
    fireEvent.submit(form);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "documentTooLarge",
    );
    entries.mockRestore();
    expect(mocks.send).not.toHaveBeenCalled();

    fireEvent.submit(form);
    await waitFor(() => expect(mocks.success).toHaveBeenCalled());
    const [companyId, sent] = mocks.send.mock.calls[0];
    expect(companyId).toBe("comp_1");
    expect(sent.get("certificate_number")).toBe("TX-2");
    expect(sent.get("reason")).toBe("txr_1");
  });
});
