import { expect, type Page, test } from "@playwright/test";
import { BASE_PATH, PASSWORD, signIn, waitForHydration } from "./support";

/**
 * Invoices and documents on a customer's order page.
 *
 * The order is seeded by scripts/e2e/bootstrap-spree.sh — a placed order
 * can't be made through checkout without Stripe — bought for a company, with
 * a receipt and a document the store made visible. The bootstrap clears the
 * invoice request and uploads these tests add.
 */

const EMAIL = "e2e-paperwork@example.com";
const ORDER_NUMBER = "R-E2E-PAPERWORK";
const PDF = Buffer.from("%PDF-1.4\n%e2e upload\n%%EOF\n");

// One order: the invoice request changes what the other tests see.
test.describe.configure({ mode: "serial" });

async function openOrder(page: Page): Promise<void> {
  await page.goto(`${BASE_PATH}/account`);
  await signIn(page, EMAIL, PASSWORD);
  await expect(
    page.getByRole("heading", { name: "Account Overview" }),
  ).toBeVisible({ timeout: 30_000 });

  await page.goto(`${BASE_PATH}/account/orders`);
  await page
    .getByRole("link", { name: `#${ORDER_NUMBER}` })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Invoices & documents" }),
  ).toBeVisible({ timeout: 30_000 });
}

test.describe("order paperwork", () => {
  test.beforeEach(async ({ page }) => {
    await openOrder(page);
  });

  test("a customer downloads the receipt and a document", async ({ page }) => {
    for (const name of ["Receipt E2E-RCPT-1", "E2E Packing slip"]) {
      const downloaded = page.waitForEvent("download");
      await page.getByRole("link", { name: `Download ${name}` }).click();
      const download = await downloaded;
      expect(download.suggestedFilename()).toMatch(/\.pdf$/);
      expect(await download.failure()).toBeNull();
    }
  });

  test("a customer adds their purchase order", async ({ page }) => {
    const label = `PO ${Date.now()}`;
    const open = page.getByRole("button", { name: "Add a document" });
    await waitForHydration(open);
    await open.click();

    const add = page.getByRole("button", { name: "Add document" });
    await page.getByRole("textbox", { name: "Document name" }).fill(label);
    await page.getByLabel("File", { exact: true }).setInputFiles({
      name: "purchase-order.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await add.click();

    await expect(
      page.getByRole("link", { name: `Download ${label}` }),
    ).toBeVisible({
      timeout: 30_000,
    });
  });

  test("a customer asks for an invoice", async ({ page }) => {
    const requested = page.getByText(
      "You asked for an invoice. It will appear here once it is issued.",
    );
    const request = page.getByRole("button", { name: "Request an invoice" });
    await expect(request.or(requested)).toBeVisible();

    // A retry finds the request the first attempt already sent.
    if (await request.isVisible()) {
      await waitForHydration(request);
      await request.click();
      await page
        .getByRole("textbox", { name: "Company name" })
        .fill("Acme Trading GmbH");
      const taxId = page.getByRole("textbox", { name: "VAT or tax number" });
      // A digit short of a German VAT number: caught before anything is sent.
      await taxId.fill("DE12345678");
      await page.getByRole("button", { name: "Send request" }).click();
      await expect(
        page.getByText("This doesn't look like a valid EU VAT number."),
      ).toBeVisible();
      await expect(requested).toBeHidden();
      await taxId.fill("DE123456789");

      // Addressed to the company's office, starting from the order's own address.
      await page
        .getByRole("checkbox", {
          name: "Send the invoice to a different address",
        })
        .click();
      const street = page.getByRole("textbox", {
        name: "Address",
        exact: true,
      });
      await expect(street).toHaveValue("7 Ledger Lane");
      await street.fill("200 Commerce Street");
      await page.getByRole("button", { name: "Send request" }).click();
    }

    await expect(requested).toBeVisible({ timeout: 30_000 });
    await expect(request).toBeHidden();
  });
});
