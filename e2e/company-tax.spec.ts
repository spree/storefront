import { expect, test } from "@playwright/test";
import { BASE_PATH, PASSWORD, signIn, waitForHydration } from "./support";

test.describe("company tax details", () => {
  test.skip(
    process.env.E2E_COMPANY_TAX !== "true",
    "This Spree takes no tax details from a company's members",
  );

  test("a member keeps the tax number and sends an exemption certificate", async ({
    page,
  }, testInfo) => {
    test.slow();
    // Created by scripts/e2e/bootstrap-spree.sh, one for each try.
    await page.goto(`${BASE_PATH}/account`);
    await signIn(
      page,
      `e2e-company-tax-${testInfo.retry}@example.com`,
      PASSWORD,
    );
    const company = page
      .getByRole("complementary")
      .getByRole("link", { name: "Company" });
    await waitForHydration(company);
    await company.click();
    const tax = page
      .getByRole("navigation", { name: "Company sections" })
      .getByRole("link", { name: "Tax" });
    await waitForHydration(tax);
    await tax.click();
    const main = page.getByRole("main");
    await expect(main.getByText("No tax number yet.")).toBeVisible({
      timeout: 30_000,
    });

    await main
      .getByLabel("Type of tax number")
      .selectOption({ label: "EU VAT" });
    const number = main.getByLabel("Tax number", { exact: true });
    await number.fill("nonsense");
    await main.getByRole("button", { name: "Add tax number" }).click();
    await expect(main.getByRole("alert")).toBeVisible({ timeout: 30_000 });
    await expect(number).toHaveValue("nonsense");
    await number.fill("DE123456788");
    await main.getByRole("button", { name: "Add tax number" }).click();
    await expect(main.getByText("DE123456788")).toBeVisible({
      timeout: 30_000,
    });

    await main.getByRole("button", { name: "Add certificate" }).click();
    await main.getByLabel("Certificate number").fill("E2E-EXEMPT-1");
    await main.getByLabel("Reason").selectOption({ index: 1 });
    await main
      .getByLabel("Where it applies")
      .selectOption({ label: "United States" });
    await main.getByLabel("State or region").selectOption({ label: "Texas" });
    await main.getByLabel("Document (optional)").setInputFiles({
      name: "resale-certificate.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%e2e\n%%EOF\n"),
    });
    await main.getByRole("button", { name: "Send for review" }).click();
    await expect(main.getByText("Waiting for review")).toBeVisible({
      timeout: 30_000,
    });
    await expect(main.getByText(/TX, United States/)).toBeVisible();

    const download = page.waitForEvent("download");
    await main
      .getByRole("link", { name: "Download resale-certificate.pdf" })
      .click();
    expect((await download).suggestedFilename()).toBe("resale-certificate.pdf");

    await main
      .getByRole("button", { name: "Withdraw certificate E2E-EXEMPT-1" })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Withdraw" })
      .click();
    await expect(main.getByText("No exemption certificate yet.")).toBeVisible({
      timeout: 30_000,
    });
  });
});
