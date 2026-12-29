import { expect, test } from "@playwright/test";
import {
  BASE_PATH,
  PASSWORD,
  signIn,
  signUp,
  waitForHydration,
} from "./support";

test.describe("customer account", () => {
  test.beforeEach(async ({ page }) => {
    await signUp(page, { firstName: "Grace", lastName: "Hopper" });
  });

  test("the account navigation reaches every section", async ({ page }) => {
    const nav = page.getByRole("complementary").getByRole("navigation");
    const sections = [
      { link: "Orders", heading: "Order History", empty: "No orders yet" },
      {
        link: "Payment Methods",
        heading: "Payment Methods",
        empty: "No payment methods saved",
      },
      { link: "Gift Cards", heading: "Gift Cards", empty: "No gift cards" },
      { link: "Addresses", heading: "Addresses", empty: "No saved addresses" },
    ];

    for (const section of sections) {
      const link = nav.getByRole("link", { name: section.link });
      await waitForHydration(link);
      await link.click();
      await expect(
        page.getByRole("heading", { level: 1, name: section.heading }),
      ).toBeVisible({ timeout: 30_000 });
      await expect(
        page.getByRole("heading", { name: section.empty }),
      ).toBeVisible();
    }
  });

  test("a customer adds and deletes an address", async ({ page }) => {
    await page
      .getByRole("complementary")
      .getByRole("link", { name: "Addresses" })
      .click();
    const addFirst = page.getByRole("button", {
      name: "Add Your First Address",
    });
    await waitForHydration(addFirst);
    await addFirst.click();

    const dialog = page.getByRole("dialog", { name: "Add New Address" });
    await dialog
      .getByRole("combobox", { name: "Country" })
      .selectOption({ label: "United States" });
    await dialog
      .getByRole("textbox", { name: "Address", exact: true })
      .fill("42 Analytical Engine Way");
    await dialog.getByRole("textbox", { name: "City" }).fill("New York");
    await dialog
      .getByRole("textbox", { name: "ZIP / Postal code" })
      .fill("10001");
    // With the United States selected the state becomes a list, enabled once
    // the country's states have loaded.
    await dialog
      .getByRole("combobox", { name: /state/i })
      .selectOption({ label: "New York" });
    await dialog.getByRole("button", { name: "Save Address" }).click();

    await expect(dialog).toBeHidden({ timeout: 30_000 });
    await expect(page.getByText("42 Analytical Engine Way")).toBeVisible();

    // The list refreshes once more after the save, and that closes a confirm
    // dialog opened just before it.
    const confirmDelete = page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete" });
    await expect(async () => {
      if (!(await confirmDelete.isVisible())) {
        await page
          .getByRole("button", { name: "Delete" })
          .first()
          .click({ timeout: 3_000 });
      }
      await confirmDelete.click({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    await expect(
      page.getByRole("heading", { name: "No saved addresses" }),
    ).toBeVisible({ timeout: 30_000 });
  });

  test("a customer updates their name", async ({ page }) => {
    await page
      .getByRole("complementary")
      .getByRole("link", { name: "Profile" })
      .click();
    const firstName = page.getByRole("textbox", { name: "First Name" });
    await expect(firstName).toHaveValue("Grace", { timeout: 30_000 });
    await waitForHydration(firstName);

    await firstName.fill("Amazing Grace");
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByText("Profile updated successfully!")).toBeVisible({
      timeout: 30_000,
    });

    await page.reload();
    await expect(page.getByRole("textbox", { name: "First Name" })).toHaveValue(
      "Amazing Grace",
      { timeout: 30_000 },
    );
  });
});

// The bootstrap gives this customer a $50 gift card with $20 used.
test("a partly used gift card is listed as active", async ({ page }) => {
  await page.goto(`${BASE_PATH}/account`);
  await signIn(page, "e2e-paperwork@example.com", PASSWORD);
  await expect(
    page.getByRole("heading", { name: "Account Overview" }),
  ).toBeVisible({ timeout: 30_000 });

  await page.goto(`${BASE_PATH}/account/gift-cards`);
  await expect(
    page.getByRole("heading", { name: "Active Gift Cards (1)" }),
  ).toBeVisible({ timeout: 30_000 });
  // While the page streams in, a hidden copy of it can sit outside `main`.
  await expect(page.getByRole("main").getByText("$30.00")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Expired \/ Redeemed/ }),
  ).toBeHidden();
});

test("account pages render each section without blocking navigation", async ({
  page,
}) => {
  await signUp(page);
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  for (const section of [
    "orders",
    "wishlist",
    "addresses",
    "credit-cards",
    "gift-cards",
    "profile",
  ]) {
    await page.goto(`${BASE_PATH}/account/${section}`);
    await expect(
      page.getByRole("main").getByRole("heading", { level: 1 }),
    ).toBeVisible({
      timeout: 30_000,
    });
  }

  // Next.js reports, in development, a page it can't show at once on a
  // navigation: data read outside a loading boundary, or a page left out.
  expect(errors.filter((error) => /instant|prerender/i.test(error))).toEqual(
    [],
  );
});
