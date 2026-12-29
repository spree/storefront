import { expect, test } from "@playwright/test";
import {
  BASE_PATH,
  formWithButton,
  PASSWORD,
  waitForHydration,
} from "./support";

// The customer fields are seeded by scripts/e2e/bootstrap-spree.sh.
test("customer fields are asked for at sign up and edited in the profile", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto(`${BASE_PATH}/account/register`);
  await waitForHydration(formWithButton(page, "Create Account"));
  await page.getByRole("textbox", { name: "First name" }).fill("Ada");
  await page.getByRole("textbox", { name: "Last name" }).fill("Lovelace");
  await page
    .getByRole("textbox", { name: "Email", exact: true })
    .fill(`e2e-${crypto.randomUUID()}@example.com`);
  await page
    .getByRole("textbox", { name: "Password", exact: true })
    .fill(PASSWORD);
  await page.getByRole("textbox", { name: "Confirm Password" }).fill(PASSWORD);
  await page.getByRole("checkbox", { name: /i agree/i }).check();

  const birthday = page.getByRole("textbox", { name: /^Birthday/ });
  await birthday.fill("12/10/1990");
  const code = page.getByRole("textbox", { name: /^Member code/ });
  await code.fill("nope");
  const create = page.getByRole("button", { name: "Create Account" });
  await create.click();

  // The store's own rule, which the browser can't check.
  await expect(code).toHaveAttribute("aria-invalid", "true", {
    timeout: 30_000,
  });
  await expect(code).toHaveAccessibleDescription(/\S/);
  await expect(birthday).toHaveValue("12/10/1990");

  await code.fill("ABC123");
  await expect(code).not.toHaveAttribute("aria-invalid");
  await create.click();
  await expect(
    page.getByRole("heading", { name: "Account Overview" }),
  ).toBeVisible({ timeout: 30_000 });

  await page.goto(`${BASE_PATH}/account/profile`);
  await expect(code).toHaveValue("ABC123", { timeout: 30_000 });
  await expect(birthday).toHaveValue("12/10/1990");
  await waitForHydration(code);

  await code.fill("XYZ789");
  await birthday.fill("");
  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect(page.getByText("Profile updated successfully!")).toBeVisible({
    timeout: 30_000,
  });

  await page.reload();
  await expect(code).toHaveValue("XYZ789", { timeout: 30_000 });
  await expect(birthday).toHaveValue("");
});
