import { expect, test } from "@playwright/test";
import {
  BASE_PATH,
  formWithButton,
  PASSWORD,
  signIn,
  waitForHydration,
} from "./support";

test.describe("company registration", () => {
  test.skip(
    process.env.E2E_COMPANY_REGISTRATION !== "true",
    "This Spree has no company registration setting",
  );

  test("a guest signs up, registers a company and waits for approval", async ({
    page,
  }) => {
    test.slow();
    const company = `E2E Harbor ${crypto.randomUUID().slice(0, 8)}`;

    await page.goto(`${BASE_PATH}/account/register`);
    const forBusiness = page.getByRole("link", {
      name: "Register your company too",
    });
    await waitForHydration(forBusiness);
    await forBusiness.click();
    await expect(page.getByText("First create your own account.")).toBeVisible({
      timeout: 30_000,
    });

    await waitForHydration(formWithButton(page, "Create Account"));
    await page.getByRole("textbox", { name: "First name" }).fill("Hana");
    await page.getByRole("textbox", { name: "Last name" }).fill("Harbor");
    await page
      .getByRole("textbox", { name: "Email", exact: true })
      .fill(`e2e-${crypto.randomUUID()}@example.com`);
    await page
      .getByRole("textbox", { name: "Password", exact: true })
      .fill(PASSWORD);
    await page
      .getByRole("textbox", { name: "Confirm Password" })
      .fill(PASSWORD);
    await page.getByRole("checkbox", { name: /i agree/i }).check();
    await page.getByRole("button", { name: "Create Account" }).click();

    const form = formWithButton(page, "Register company");
    await waitForHydration(form);
    await form.getByRole("textbox", { name: "Company name" }).fill(company);
    await form.getByRole("textbox", { name: /Industry/ }).fill("Shipping");
    await form.getByRole("button", { name: "Register company" }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: company }),
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      page.getByRole("heading", { name: `${company} is waiting for approval` }),
    ).toBeVisible();

    // Until they confirm their email, Spree refuses their invitations.
    await expect(
      page.getByRole("heading", { name: "Check your inbox" }),
    ).toBeVisible();
    const resend = page.getByRole("button", { name: "Send the link again" });
    await waitForHydration(resend);
    await resend.click();
    await expect(page.getByText("a new link is on its way")).toBeVisible();

    // While they wait, the company is theirs to set up.
    await expect(
      page.getByRole("link", { name: "Add the company's addresses" }),
    ).toBeVisible();

    // Each customer registers one company.
    await page.goto(`${BASE_PATH}/account/company/register`);
    await expect(
      page.getByRole("heading", { level: 1, name: company }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("a customer without a company finds registration in the account", async ({
    page,
  }) => {
    await page.goto(`${BASE_PATH}/account`);
    await signIn(page, "e2e-paperwork@example.com", PASSWORD);
    const prompt = page.getByRole("link", { name: /Buying for a business/ });
    await waitForHydration(prompt);
    await prompt.click();
    await expect(
      page.getByRole("heading", { level: 1, name: "Register your company" }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("an emailed confirmation link waits for a press, and offers another when it no longer works", async ({
    page,
  }) => {
    // The link in the email has no country or language.
    await page.goto("/account/confirm-email?token=e2e-spent");
    const confirm = page.getByRole("button", { name: "Confirm email" });
    await waitForHydration(confirm);
    await expect(page).toHaveURL(
      `${BASE_PATH}/account/confirm-email?token=e2e-spent`,
    );
    await confirm.click();
    await expect(
      page.getByRole("heading", { name: "This link no longer works" }),
    ).toBeVisible({ timeout: 30_000 });

    await page
      .getByRole("textbox", { name: "Email", exact: true })
      .fill(`e2e-${crypto.randomUUID()}@example.com`);
    await page.getByRole("button", { name: "Send me a link" }).click();
    await expect(page.getByText("a new link is on its way")).toBeVisible();
  });
});
