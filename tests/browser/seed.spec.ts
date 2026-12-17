import { expect, test } from "@playwright/test";

// The Playwright agents start from this test: it opens the seeded app on the "Home" list.
test("seed", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("List", { exact: true })).toHaveValue("1");
});
