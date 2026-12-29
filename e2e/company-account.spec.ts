import { expect, type Page, test } from "@playwright/test";
import {
  BASE_PATH,
  formWithButton,
  PASSWORD,
  signIn,
  waitForHydration,
} from "./support";

const ADMIN = "e2e-company-admin@example.com";
const BUYER = "e2e-company-buyer@example.com";
const COMPANY = "E2E Acme";

const sections = (page: Page) =>
  page.getByRole("navigation", { name: "Company sections" });

/** Signs in and opens the company area from the account's menu. */
async function openCompany(page: Page, email: string): Promise<void> {
  await page.goto(`${BASE_PATH}/account`);
  await signIn(page, email, PASSWORD);
  const link = page
    .getByRole("complementary")
    .getByRole("link", { name: "Company" });
  await waitForHydration(link);
  await link.click();
  await expect(
    page.getByRole("heading", { level: 1, name: COMPANY }),
  ).toBeVisible({ timeout: 30_000 });
}

async function openSection(page: Page, name: string): Promise<void> {
  const link = sections(page).getByRole("link", { name });
  await waitForHydration(link);
  await link.click();
  await expect(link).toHaveAttribute("aria-current", "page", {
    timeout: 30_000,
  });
}

test.describe("company account", () => {
  test.skip(
    process.env.E2E_COMPANY_ROLES !== "true",
    "This Spree has no company roles",
  );

  test("a new person joins through the invitation, and their role decides what they see", async ({
    page,
    browser,
  }, testInfo) => {
    test.slow();
    const invitee = `e2e-company-invitee-${testInfo.retry}@example.com`;

    // The email's link has no country or language.
    await page.goto(
      `/account/company-invitation?token=e2e-company-invitation-${testInfo.retry}`,
    );
    await expect(
      page.getByRole("heading", { name: `Join ${COMPANY}` }),
    ).toBeVisible({ timeout: 30_000 });
    await waitForHydration(formWithButton(page, "Create Account"));
    await expect(
      page.getByRole("textbox", { name: "Email", exact: true }),
    ).toHaveValue(invitee);
    await page.getByRole("textbox", { name: "First name" }).fill("Ivy");
    await page.getByRole("textbox", { name: "Last name" }).fill("Invitee");
    await page
      .getByRole("textbox", { name: "Password", exact: true })
      .fill(PASSWORD);
    await page
      .getByRole("textbox", { name: "Confirm Password" })
      .fill(PASSWORD);
    await page.getByRole("checkbox", { name: /i agree/i }).check();
    await page.getByRole("button", { name: "Create Account" }).click();

    await expect(
      page.getByRole("heading", { name: `You joined ${COMPANY}` }),
    ).toBeVisible({ timeout: 30_000 });
    await page.getByRole("link", { name: "Open company" }).click();
    await expect(sections(page)).toBeVisible({ timeout: 30_000 });
    await expect(
      sections(page).getByRole("link", { name: "Members" }),
    ).toHaveCount(0);

    // An admin gives them a role that manages members.
    const admin = await (await browser.newContext()).newPage();
    await openCompany(admin, ADMIN);
    await openSection(admin, "Members");
    const role = admin.getByRole("combobox", { name: `Role of ${invitee}` });
    await waitForHydration(role);
    await role.selectOption({ label: "Admin" });
    await admin
      .getByRole("button", { name: `Save the role of ${invitee}` })
      .click();
    await expect(admin.getByText(`${invitee} has a new role`)).toBeVisible({
      timeout: 30_000,
    });
    await page.reload();
    await openSection(page, "Members");
    await expect(
      page.getByRole("listitem").filter({ hasText: ADMIN }),
    ).toBeVisible();

    // Removed while the page is open: the next change is refused.
    await admin.getByRole("button", { name: `Remove ${invitee}` }).click();
    await admin
      .getByRole("alertdialog")
      .getByRole("button", { name: "Remove" })
      .click();
    await expect(admin.getByText(`${invitee} was removed`)).toBeVisible({
      timeout: 30_000,
    });
    await page
      .getByRole("textbox", { name: "Email", exact: true })
      .fill("late@example.com");
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(
      page.getByRole("heading", { name: "Company not found" }),
    ).toBeVisible({ timeout: 30_000 });

    // The link worked once.
    await page.goto(
      `/account/company-invitation?token=e2e-company-invitation-${testInfo.retry}`,
    );
    await expect(
      page.getByRole("heading", {
        name: "This invitation was already accepted",
      }),
    ).toBeVisible({ timeout: 30_000 });
    await admin.context().close();
  });

  test("an admin invites someone, revokes it, and keeps the address book", async ({
    page,
  }) => {
    const email = `e2e-${crypto.randomUUID()}@example.com`;
    await openCompany(page, ADMIN);

    await openSection(page, "Members");
    await waitForHydration(formWithButton(page, "Send invitation"));
    await page.getByRole("textbox", { name: "Email", exact: true }).fill(email);
    await page.getByRole("button", { name: "Send invitation" }).click();
    const revoke = page.getByRole("button", {
      name: `Revoke the invitation to ${email}`,
    });
    await expect(revoke).toBeVisible({ timeout: 30_000 });
    await revoke.click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Revoke" })
      .click();
    await expect(revoke).toHaveCount(0, { timeout: 30_000 });

    await openSection(page, "Addresses");
    const street = `${Date.now()} Dock Road`;
    const add = page
      .getByRole("button", { name: /^add (your first )?address$/i })
      .first();
    await waitForHydration(add);
    await add.click();
    const dialog = page.getByRole("dialog", { name: "Add New Address" });
    await dialog
      .getByRole("combobox", { name: "Country" })
      .selectOption({ label: "United States" });
    await dialog.getByRole("textbox", { name: "First name" }).fill("Dock");
    await dialog.getByRole("textbox", { name: "Last name" }).fill("Desk");
    await dialog
      .getByRole("textbox", { name: "Address", exact: true })
      .fill(street);
    await dialog.getByRole("textbox", { name: "City" }).fill("New York");
    await dialog.getByRole("textbox", { name: /zip/i }).fill("10001");
    await dialog.getByRole("textbox", { name: /phone/i }).fill("5555550100");
    await dialog
      .getByRole("combobox", { name: /state/i })
      .selectOption({ label: "New York" });
    await dialog.getByRole("button", { name: "Save Address" }).click();
    await expect(page.getByText(street)).toBeVisible({ timeout: 30_000 });
  });

  test("orders are everyone's for an admin and only their own for a buyer", async ({
    page,
    browser,
  }) => {
    await openCompany(page, ADMIN);
    await openSection(page, "Orders");
    await expect(
      page.getByRole("heading", { level: 1, name: "Company orders" }),
    ).toBeVisible();
    // The division's order, and one a colleague placed.
    await expect(
      page.getByRole("link", { name: "#R-E2E-COMPANY-1", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "View #R-E2E-COMPANY-2" }).click();
    await expect(
      page.getByRole("heading", { name: "Order #R-E2E-COMPANY-2" }),
    ).toBeVisible({ timeout: 30_000 });
    // A colleague's files can be read, and only the buyer may add one.
    const file = page.getByRole("link", { name: /E2E Delivery note/ });
    await expect(file).toBeVisible({ timeout: 30_000 });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      file.click(),
    ]);
    expect(download.suggestedFilename()).toBe("delivery-note.pdf");
    await expect(
      page.getByRole("button", { name: "Add document" }),
    ).toHaveCount(0);

    const buyer = await (await browser.newContext()).newPage();
    await openCompany(buyer, BUYER);
    await openSection(buyer, "Orders");
    await expect(
      buyer.getByRole("heading", {
        level: 1,
        name: "Your orders for this company",
      }),
    ).toBeVisible();
    await expect(
      buyer.getByRole("link", { name: "#R-E2E-COMPANY-2", exact: true }),
    ).toBeVisible();
    await expect(
      buyer.getByRole("link", { name: "#R-E2E-COMPANY-1", exact: true }),
    ).toHaveCount(0);
    await buyer.context().close();
  });
});
