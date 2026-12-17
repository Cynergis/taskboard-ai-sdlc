import { expect, test } from "@playwright/test";

test("creates and completes a task", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Title").fill("Book the dentist");
  await page.getByLabel("Owner").fill("Ana");
  await page.getByRole("button", { name: "Add task" }).click();

  const task = page.getByRole("listitem").filter({ hasText: "Book the dentist" });
  await expect(task).toContainText("Owner: Ana");
  await task.getByRole("button", { name: "Complete Book the dentist" }).click();
  await expect(task).toContainText("Done");
});
