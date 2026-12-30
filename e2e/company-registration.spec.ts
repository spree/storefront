import { expect, type Locator, test } from "@playwright/test";
import {
  BASE_PATH,
  formWithButton,
  PASSWORD,
  signIn,
  waitForHydration,
} from "./support";

async function fillInBusiness(
  form: Locator,
  { email, company }: { email: string; company: string },
): Promise<void> {
  await waitForHydration(form);
  const fill = (name: string | RegExp, value: string) =>
    form.getByRole("textbox", { name, exact: true }).fill(value);
  await fill("First name", "Hana");
  await fill("Last name", "Harbor");
  await fill("Email", email);
  await fill("Password", PASSWORD);
  await fill("Confirm Password", PASSWORD);
  await fill("Company name", company);
  await fill(/Industry/, "Shipping");
  await form.getByRole("checkbox", { name: /i agree/i }).check();
}

const submitBusiness = (form: Locator) =>
  form
    .getByRole("button", { name: "Create account and register company" })
    .click();

test.describe("company registration", () => {
  test.skip(
    process.env.E2E_COMPANY_REGISTRATION !== "true",
    "This Spree has no company registration setting",
  );

  test("a guest creates an account and registers a company with one form", async ({
    page,
  }) => {
    test.slow();
    const company = `E2E Harbor ${crypto.randomUUID().slice(0, 8)}`;

    await page.goto(`${BASE_PATH}/account/register`);
    const forBusiness = page
      .getByRole("main")
      .getByRole("link", { name: "Register your company" });
    await waitForHydration(forBusiness);
    await forBusiness.click();
    await expect(page).toHaveURL(`${BASE_PATH}/account/register/business`, {
      timeout: 30_000,
    });

    const form = formWithButton(page, "Create account and register company");
    await fillInBusiness(form, {
      email: `e2e-${crypto.randomUUID()}@example.com`,
      company,
    });
    await submitBusiness(form);

    await expect(
      page.getByRole("heading", { level: 1, name: company }),
    ).toBeVisible({ timeout: 30_000 });
    // What happens next: they confirm their email, and the store approves.
    await expect(
      page.getByRole("heading", { name: "Confirm your email" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: `${company} is waiting for approval` }),
    ).toBeVisible();

    // While they wait, the company is theirs to set up.
    await expect(
      page.getByRole("link", { name: "Add the company's addresses" }),
    ).toBeVisible();

    // Each customer registers one company, so both forms lead to it now.
    for (const path of ["company/register", "register/business"]) {
      await page.goto(`${BASE_PATH}/account/${path}`);
      await expect(
        page.getByRole("heading", { level: 1, name: company }),
      ).toBeVisible({ timeout: 30_000 });
    }
  });

  test("a buyer whose email has an account is offered to sign in and go on", async ({
    page,
  }) => {
    await page.goto(`${BASE_PATH}/account/register/business`);
    const form = formWithButton(page, "Create account and register company");
    await fillInBusiness(form, {
      email: "e2e-paperwork@example.com",
      company: "E2E Harbor",
    });
    await submitBusiness(form);

    const signInLink = form
      .getByRole("alert")
      .getByRole("link", { name: "Sign in" });
    await expect(signInLink).toBeVisible({ timeout: 30_000 });
    await signInLink.click();
    await signIn(page, "e2e-paperwork@example.com", PASSWORD);
    await expect(page).toHaveURL(`${BASE_PATH}/account/company/register`, {
      timeout: 30_000,
    });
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
