import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";
import { BASE_PATH } from "./support";

test("another site can't show the store in a frame", async ({
  page,
  baseURL,
}) => {
  const store = new URL(BASE_PATH, baseURL).href;
  // A real server, because Chromium refuses to frame a local address from an
  // intercepted page whatever the store answers.
  const otherSite = createServer((_, response) => {
    response.setHeader("Content-Type", "text/html");
    response.end(`<iframe src="${store}"></iframe>`);
  });
  await new Promise<void>((resolve) =>
    otherSite.listen(0, "127.0.0.1", resolve),
  );

  try {
    const { port } = otherSite.address() as AddressInfo;
    const refused = page.waitForEvent("console", {
      predicate: (message) => message.text().includes("X-Frame-Options"),
      timeout: 30_000,
    });
    await page.goto(`http://127.0.0.1:${port}/`);
    await refused;

    await expect(page.frameLocator("iframe").getByRole("banner")).toHaveCount(
      0,
    );
  } finally {
    otherSite.closeAllConnections();
    otherSite.close();
  }
});
