// spec: specs/duplicate-detection/spec.md
// test plan: specs/duplicate-detection/test-plan.md (Browser, B1 to B21)
// seed: tests/browser/seed.spec.ts

import { expect, test, type Dialog, type Locator, type Page } from "@playwright/test";

const BANNER = "Possible duplicate of";

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Rows of the list labelled "Tasks" whose own title is exactly `title` (case-sensitive).
function rows(page: Page, title: string): Locator {
  return page
    .getByRole("list", { name: "Tasks" })
    .getByRole("listitem")
    .filter({ has: page.locator(".title", { hasText: new RegExp(`^${escapeRegExp(title)}$`) }) });
}

function banner(row: Locator): Locator {
  return row.getByText(BANNER);
}

async function addTask(page: Page, title: string): Promise<void> {
  const row = rows(page, title);
  const before = await row.count();
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(row).toHaveCount(before + 1);
}

async function addTasks(page: Page, title: string, times: number): Promise<void> {
  for (let i = 0; i < times; i++) await addTask(page, title);
}

async function setMarker(page: Page): Promise<void> {
  await page.evaluate(() => {
    (window as unknown as { __noReload: boolean }).__noReload = true;
  });
}

async function expectMarker(page: Page): Promise<void> {
  expect(
    await page.evaluate(() => (window as unknown as { __noReload?: boolean }).__noReload),
  ).toBe(true);
}

// "Highlighted" means the row's computed outline or background differs from an ordinary row.
async function styleOf(row: Locator): Promise<string> {
  return row.evaluate((el) => {
    const s = getComputedStyle(el);
    return `${s.outline}|${s.backgroundColor}`;
  });
}

// The seeded, completed "Water the plants" row in "Home" is an ordinary, unhighlighted row.
async function ordinaryStyle(page: Page): Promise<string> {
  return styleOf(rows(page, "Water the plants").first());
}

async function expectHighlighted(row: Locator, ordinary: string): Promise<void> {
  await expect.poll(() => styleOf(row)).not.toBe(ordinary);
}

async function highlightedCount(page: Page, ordinary: string): Promise<number> {
  return page
    .getByRole("list", { name: "Tasks" })
    .getByRole("listitem")
    .evaluateAll((els, plain) => {
      return els.filter((el) => {
        const s = getComputedStyle(el);
        return `${s.outline}|${s.backgroundColor}` !== plain;
      }).length;
    }, ordinary);
}

async function expectHighlightedCount(page: Page, ordinary: string, count: number): Promise<void> {
  await expect.poll(() => highlightedCount(page, ordinary)).toBe(count);
}

function recordDialogs(page: Page): Dialog[] {
  const dialogs: Dialog[] = [];
  page.on("dialog", (dialog) => {
    dialogs.push(dialog);
    void dialog.dismiss();
  });
  return dialogs;
}

test.describe("Duplicate task detection (browser)", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expect(page.getByLabel("List", { exact: true })).toHaveValue("1");
  });

  test("R1.6 adds a task that matches an open one without confirmation or error", async ({ page }) => {
    // B1: "Home" with open "Feed the cat" added through the page; a dialog listener records dialogs
    const dialogs = recordDialogs(page);
    await addTask(page, "Feed the cat");

    // Type "Feed the cat" in Title, click "Add task" once
    await addTask(page, "Feed the cat");

    // A second "Feed the cat" row appears; no dialog; error box hidden; Title empty
    await expect(rows(page, "Feed the cat")).toHaveCount(2);
    expect(dialogs).toHaveLength(0);
    await expect(page.getByRole("alert")).toBeHidden();
    await expect(page.getByLabel("Title")).toHaveValue("");

    // After a reload both rows are still listed
    await page.reload();
    await expect(rows(page, "Feed the cat")).toHaveCount(2);
  });

  test("R7.1 shows the banner on the new row without a reload, linking the earlier title", async ({ page }) => {
    // B2: seeded open "Buy milk" in "Home"; no-reload marker set
    await expect(rows(page, "Buy milk")).toHaveCount(1);
    await setMarker(page);

    // Add "buy milk" through the page
    await addTask(page, "buy milk");

    // The new row contains the banner with a link named exactly "Buy milk"
    const newRow = rows(page, "buy milk");
    await expect(newRow).toContainText("Possible duplicate of Buy milk");
    await expect(newRow.getByRole("link", { name: "Buy milk", exact: true })).toBeVisible();
    await expectMarker(page);

    // The seeded "Buy milk" row has no banner
    await expect(banner(rows(page, "Buy milk"))).toHaveCount(0);
  });

  test("R7.1 writes the earlier title in the banner link as it was saved (accents)", async ({ page }) => {
    // B3: "Home" with open "Été à Paris" added through the page
    await addTask(page, "Été à Paris");

    // Add "ÉTÉ À PARIS"
    await addTask(page, "ÉTÉ À PARIS");

    // The new row's banner link text is exactly "Été à Paris"
    await expect(rows(page, "ÉTÉ À PARIS").getByRole("link")).toHaveText("Été à Paris");
  });

  test("R7.2 keeps the banner on the same row after a reload", async ({ page }) => {
    // B4: "Book the plumber" added twice; the second row has the banner
    await addTasks(page, "Book the plumber", 2);
    const plumbers = rows(page, "Book the plumber");
    await expect(banner(plumbers.nth(1))).toBeVisible();
    const id = await plumbers.nth(1).getAttribute("id");
    expect(id).toMatch(/^task-\d+$/);

    // Reload the page
    await page.reload();

    // The banner is on li#task-N, its link reads "Book the plumber"; the first row has no banner
    const flagged = page.locator(`li#${id}`);
    await expect(banner(flagged)).toBeVisible();
    await expect(flagged.getByRole("link")).toHaveText("Book the plumber");
    await expect(banner(rows(page, "Book the plumber").first())).toHaveCount(0);
  });

  test("R7.3 shows no banner on the other seeded rows", async ({ page }) => {
    // B5: look at "Clean the gutters" and "Water the plants" in "Home"
    for (const title of ["Clean the gutters", "Water the plants"]) {
      const row = rows(page, title).first();
      await expect(row).toBeVisible();
      await expect(row).not.toContainText(BANNER);
      await expect(row.getByRole("link")).toHaveCount(0);
    }

    // Then "Send the report" in "Work"
    await page.getByLabel("List", { exact: true }).selectOption({ label: "Work" });
    const report = rows(page, "Send the report").first();
    await expect(report).toBeVisible();
    await expect(report).not.toContainText(BANNER);
    await expect(report.getByRole("link")).toHaveCount(0);
  });

  test("R7.3 shows no banner when the earlier task is 31 days old", async ({ page }) => {
    // B6: seeded open "Clean the gutters", created 31 days before the run
    await expect(rows(page, "Clean the gutters")).toHaveCount(1);

    // Add "Clean the gutters" in "Home"
    await addTask(page, "Clean the gutters");

    // The new row has no banner
    const newRow = rows(page, "Clean the gutters").nth(1);
    await expect(newRow).toBeVisible();
    await expect(banner(newRow)).toHaveCount(0);
  });

  test("R7.3 shows no banner when the earlier task is completed", async ({ page }) => {
    // B7: seeded "Water the plants", completed
    await expect(rows(page, "Water the plants").first()).toContainText("Done");

    // Add "Water the plants" in "Home"
    await addTask(page, "Water the plants");

    // The new row has no banner
    const newRow = rows(page, "Water the plants").nth(1);
    await expect(newRow).toBeVisible();
    await expect(banner(newRow)).toHaveCount(0);
  });

  test("R7.3 shows no banner when the open match is in another list", async ({ page }) => {
    // B8: seeded open "Buy milk" in "Home"
    await expect(rows(page, "Buy milk")).toHaveCount(1);

    // Select "Work", add "Buy milk"
    await page.getByLabel("List", { exact: true }).selectOption({ label: "Work" });
    await expect(rows(page, "Send the report")).toHaveCount(1);
    await addTask(page, "Buy milk");

    // The new "Work" row has no banner
    const newRow = rows(page, "Buy milk");
    await expect(newRow).toHaveCount(1);
    await expect(banner(newRow)).toHaveCount(0);
  });

  test("R7.3 shows no banner when the title differs by punctuation", async ({ page }) => {
    // B9: "Home" with open "Mop the floor" added through the page
    await addTask(page, "Mop the floor");

    // Add "Mop the floor."
    await addTask(page, "Mop the floor.");

    // The new row has no banner
    const newRow = rows(page, "Mop the floor.");
    await expect(newRow).toBeVisible();
    await expect(banner(newRow)).toHaveCount(0);
  });

  test("R7.4 removes the banner without a reload when the earlier task is completed", async ({ page }) => {
    // B10: "Call the bank" added twice; the second row has the banner; marker set
    await addTasks(page, "Call the bank", 2);
    const bank = rows(page, "Call the bank");
    await expect(banner(bank.nth(1))).toBeVisible();
    await setMarker(page);

    // Click "Complete Call the bank" in the first row
    await bank.first().getByRole("button", { name: "Complete Call the bank" }).click();

    // The first row shows "Done"; the second has no banner and still has its Complete button
    await expect(bank.first()).toContainText("Done");
    await expect(banner(bank.nth(1))).toHaveCount(0);
    await expect(bank.nth(1).getByRole("button", { name: "Complete Call the bank" })).toBeVisible();
    await expectMarker(page);
  });

  test("R7.4 removes both banners when the earliest of three is completed", async ({ page }) => {
    // B11: "Pay the rent" added three times (A, B, C); B and C have the banner
    await addTasks(page, "Pay the rent", 3);
    const rent = rows(page, "Pay the rent");
    for (const i of [1, 2]) {
      await expect(banner(rent.nth(i))).toBeVisible();
      await expect(rent.nth(i).getByRole("link")).toHaveText("Pay the rent");
    }
    await setMarker(page);

    // Complete A
    await rent.first().getByRole("button", { name: "Complete Pay the rent" }).click();

    // Neither B nor C has a banner; marker still set
    await expect(rent.first()).toContainText("Done");
    await expect(banner(rent.nth(1))).toHaveCount(0);
    await expect(banner(rent.nth(2))).toHaveCount(0);
    await expectMarker(page);
  });

  test("R7.5 removes the banner without a reload when the flagged task is completed", async ({ page }) => {
    // B12: "Order stamps" added twice; the second row has the banner; marker set
    await addTasks(page, "Order stamps", 2);
    const stamps = rows(page, "Order stamps");
    await expect(banner(stamps.nth(1))).toBeVisible();
    await setMarker(page);

    // Click the Complete button in the second row
    await stamps.nth(1).getByRole("button", { name: "Complete Order stamps" }).click();

    // The second row shows "Done" and has no banner; the first row is still open
    await expect(stamps.nth(1)).toContainText("Done");
    await expect(banner(stamps.nth(1))).toHaveCount(0);
    await expect(stamps.first().getByRole("button", { name: "Complete Order stamps" })).toBeVisible();
    await expectMarker(page);
  });

  test("R7.6 shows a title with markup as text and runs no script", async ({ page }) => {
    // B13: a dialog listener records any dialog
    const dialogs = recordDialogs(page);
    const markup = "<img src=x onerror=alert(1)>";

    // Add the markup title through the page, then add it again
    await addTasks(page, markup, 2);

    // The second row's banner link has text content exactly the markup
    const second = rows(page, markup).nth(1);
    await expect(second.getByRole("link")).toHaveText(markup);
    await expect(second.getByRole("link")).toHaveJSProperty("textContent", markup);

    // The list holds no img element
    await expect(page.getByRole("list", { name: "Tasks" }).locator("img")).toHaveCount(0);

    // After waiting 1 s no dialog was recorded
    const raised = await page.waitForEvent("dialog", { timeout: 1000 }).then(
      () => true,
      () => false,
    );
    expect(raised).toBe(false);
    expect(dialogs).toHaveLength(0);
  });

  test("R8.1 scrolls to and highlights the earlier task when the link is clicked", async ({ page, request }) => {
    // B14: viewport 1280 x 400; "Water the lawn", 20 fillers, "Water the lawn" again, through the API
    await page.setViewportSize({ width: 1280, height: 400 });
    const post = (title: string) => request.post("/api/lists/1/tasks", { data: { title } });
    await post("Water the lawn");
    for (let i = 1; i <= 20; i++) await post(`Filler B14-${i}`);
    await post("Water the lawn");
    await page.goto("/");
    const ordinary = await ordinaryStyle(page);
    const lawn = rows(page, "Water the lawn");
    await expect(lawn).toHaveCount(2);

    // Scroll the banner link into view; the first row is not in the viewport
    const link = lawn.nth(1).getByRole("link", { name: "Water the lawn" });
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeInViewport();
    await expect(lawn.first()).not.toBeInViewport();

    // Click the link
    await link.click();

    // The first row is in view and highlighted; the second is not; exactly one row is highlighted
    await expect(lawn.first()).toBeInViewport();
    await expectHighlighted(lawn.first(), ordinary);
    expect(await styleOf(lawn.nth(1))).toBe(ordinary);
    await expectHighlightedCount(page, ordinary, 1);
  });

  test("R8.1 scrolls to and highlights the earlier task when the link is activated with Enter", async ({ page, request }) => {
    // B15: as B14 with "Rake the leaves" and fillers "Filler B15-n"
    await page.setViewportSize({ width: 1280, height: 400 });
    const post = (title: string) => request.post("/api/lists/1/tasks", { data: { title } });
    await post("Rake the leaves");
    for (let i = 1; i <= 20; i++) await post(`Filler B15-${i}`);
    await post("Rake the leaves");
    await page.goto("/");
    const ordinary = await ordinaryStyle(page);
    const leaves = rows(page, "Rake the leaves");
    await expect(leaves).toHaveCount(2);

    // focus() the banner link; the first row is not in the viewport
    const link = leaves.nth(1).getByRole("link", { name: "Rake the leaves" });
    await link.scrollIntoViewIfNeeded();
    await link.focus();
    await expect(link).toBeFocused();
    await expect(leaves.first()).not.toBeInViewport();

    // Press Enter
    await page.keyboard.press("Enter");

    // The first row is in view and highlighted; exactly one row is highlighted
    await expect(leaves.first()).toBeInViewport();
    await expectHighlighted(leaves.first(), ordinary);
    await expectHighlightedCount(page, ordinary, 1);
  });

  test("R8.2 highlights only the row of the link that was activated last", async ({ page }) => {
    // B16: "Alpha task", "Beta task", "Alpha task", "Beta task" added in that order
    for (const title of ["Alpha task", "Beta task", "Alpha task", "Beta task"]) {
      await addTask(page, title);
    }
    const ordinary = await ordinaryStyle(page);
    const alpha = rows(page, "Alpha task");
    const beta = rows(page, "Beta task");

    // Click the banner link in the second "Alpha task" row
    await alpha.nth(1).getByRole("link").click();

    // Only the first "Alpha task" row is highlighted
    await expectHighlighted(alpha.first(), ordinary);
    await expectHighlightedCount(page, ordinary, 1);

    // Then the one in the second "Beta task" row
    await beta.nth(1).getByRole("link").click();

    // Only the first "Beta task" row is highlighted
    await expectHighlighted(beta.first(), ordinary);
    await expect.poll(() => styleOf(alpha.first())).toBe(ordinary);
    await expectHighlightedCount(page, ordinary, 1);
  });

  test("R8.3 clears the highlight when a task is added", async ({ page }) => {
    // B17: "Fix the tap" added twice; the link clicked, so the first row is highlighted
    await addTasks(page, "Fix the tap", 2);
    const ordinary = await ordinaryStyle(page);
    const tap = rows(page, "Fix the tap");
    await tap.nth(1).getByRole("link").click();
    await expectHighlighted(tap.first(), ordinary);

    // Add "Fix the sink"
    await addTask(page, "Fix the sink");

    // No row is highlighted
    await expectHighlightedCount(page, ordinary, 0);
  });

  test("R8.3 clears the highlight when another task is completed", async ({ page }) => {
    // B18: "Dry the car" added, then "Wash the car" twice; the link clicked
    await addTask(page, "Dry the car");
    await addTasks(page, "Wash the car", 2);
    const ordinary = await ordinaryStyle(page);
    const wash = rows(page, "Wash the car");
    await wash.nth(1).getByRole("link").click();
    await expectHighlighted(wash.first(), ordinary);

    // Click "Complete Dry the car" (a row that is not highlighted)
    const dry = rows(page, "Dry the car");
    await dry.getByRole("button", { name: "Complete Dry the car" }).click();
    await expect(dry).toContainText("Done");

    // No row is highlighted
    await expectHighlightedCount(page, ordinary, 0);
  });

  test("R8.3 clears the highlight when the highlighted task is completed", async ({ page }) => {
    // B19: "Paint the fence" added twice; the link clicked, so the first row is highlighted
    await addTasks(page, "Paint the fence", 2);
    const ordinary = await ordinaryStyle(page);
    const fence = rows(page, "Paint the fence");
    await fence.nth(1).getByRole("link").click();
    await expectHighlighted(fence.first(), ordinary);

    // Complete the highlighted (first) "Paint the fence" row
    await fence.first().getByRole("button", { name: "Complete Paint the fence" }).click();
    await expect(fence.first()).toContainText("Done");

    // No row is highlighted
    await expectHighlightedCount(page, ordinary, 0);
  });

  test("R8.3 clears the highlight when the list changes", async ({ page }) => {
    // B20: "Hang the shelf" added twice; the link clicked, so the first row is highlighted
    await addTasks(page, "Hang the shelf", 2);
    const ordinary = await ordinaryStyle(page);
    const shelf = rows(page, "Hang the shelf");
    await shelf.nth(1).getByRole("link").click();
    await expectHighlighted(shelf.first(), ordinary);

    // Select "Work"
    const listSelect = page.getByLabel("List", { exact: true });
    await listSelect.selectOption({ label: "Work" });
    await expect(rows(page, "Send the report")).toHaveCount(1);

    // No row is highlighted in "Work"
    await expectHighlightedCount(page, ordinary, 0);

    // Then select "Home" again
    await listSelect.selectOption({ label: "Home" });
    await expect(shelf).toHaveCount(2);

    // No row is highlighted in "Home"
    await expectHighlightedCount(page, ordinary, 0);
  });

  test("R8.3 clears the highlight on reload and leaves the URL unchanged", async ({ page }) => {
    // B21: "Sweep the porch" added twice; the link clicked, so the first row is highlighted
    await addTasks(page, "Sweep the porch", 2);
    const ordinary = await ordinaryStyle(page);
    const porch = rows(page, "Sweep the porch");
    const urlBefore = page.url();
    await porch.nth(1).getByRole("link").click();
    await expectHighlighted(porch.first(), ordinary);

    // Check the URL: unchanged by the click (no #task-N)
    await expect(page).toHaveURL(urlBefore);
    expect(page.url()).not.toContain("#task-");

    // Reload the page
    await page.reload();

    // No row is highlighted and the banner is still on the second row
    await expect(porch).toHaveCount(2);
    await expect(banner(porch.nth(1))).toBeVisible();
    await expectHighlightedCount(page, ordinary, 0);
  });
});
