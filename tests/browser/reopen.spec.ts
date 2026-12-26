// spec: specs/F2-reopen-task/spec.md
// test plan: specs/F2-reopen-task/test-plan.md (Browser, B1 to B5)
// seed: tests/browser/seed.spec.ts
//
// The browser tests share one database for the whole run. Every task here is created by the test,
// through the API, in the list "Work", and its row is found by its ID. No seeded task is touched.

import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext, type Dialog, type Locator, type Page } from "@playwright/test";

type Task = { id: number; title: string; duplicateOf: number | null; completedAt: string | null };

const BANNER = "Possible duplicate of";

function unique(title: string): string {
  return `${title} ${randomUUID().slice(0, 8)}`;
}

async function workListId(request: APIRequestContext): Promise<number> {
  const res = await request.get("/api/lists");
  expect(res.ok()).toBe(true);
  const lists = (await res.json()) as { id: number; name: string }[];
  const work = lists.find((list) => list.name === "Work");
  expect(work).toBeDefined();
  return work!.id;
}

async function createTask(request: APIRequestContext, title: string): Promise<Task> {
  const res = await request.post(`/api/lists/${await workListId(request)}/tasks`, { data: { title } });
  expect(res.status()).toBe(201);
  return (await res.json()) as Task;
}

async function completeTask(request: APIRequestContext, id: number): Promise<void> {
  const res = await request.post(`/api/tasks/${id}/complete`, { data: {} });
  expect(res.status()).toBe(200);
}

// Opens the page, waits for the first list to be drawn, selects "Work", and returns the task's row.
async function openWork(page: Page, id: number): Promise<Locator> {
  await page.goto("/");
  const list = page.getByRole("list", { name: "Tasks" });
  await expect(list.getByRole("listitem").first()).toBeVisible();
  await page.getByLabel("List", { exact: true }).selectOption({ label: "Work" });
  const row = page.locator(`li#task-${id}`);
  await expect(row).toBeVisible();
  return row;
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

test.describe("Reopen a completed task (browser)", () => {
  test("R4.1 shows Done and a Reopen button on a completed task", async ({ page, request }) => {
    // B1
    const title = unique("File the expenses");
    const task = await createTask(request, title);
    await completeTask(request, task.id);

    const row = await openWork(page, task.id);

    await expect(row.locator(".status")).toHaveText("Done");
    const reopen = row.getByRole("button", { name: `Reopen ${title}`, exact: true });
    await expect(reopen).toBeVisible();
    await expect(reopen).toHaveText("Reopen");
  });

  test("R4.2 reopens the task without a page reload", async ({ page, request }) => {
    // B2
    const title = unique("Book the room");
    const task = await createTask(request, title);
    await completeTask(request, task.id);
    const row = await openWork(page, task.id);
    await setMarker(page);

    await row.getByRole("button", { name: `Reopen ${title}`, exact: true }).click();

    const complete = row.getByRole("button", { name: `Complete ${title}`, exact: true });
    await expect(complete).toBeVisible();
    await expect(complete).toHaveText("Complete");
    await expect(row.locator(".status")).toHaveCount(0);
    await expect(row.getByRole("button", { name: /^Reopen/ })).toHaveCount(0);
    await expect(page.getByRole("alert")).toBeHidden();
    await expectMarker(page);
  });

  test("R4.3 shows no Reopen button on an open task", async ({ page, request }) => {
    // B3
    const title = unique("Order the cake");
    const task = await createTask(request, title);

    const row = await openWork(page, task.id);

    await expect(row.getByRole("button", { name: `Complete ${title}`, exact: true })).toBeVisible();
    await expect(row.getByRole("button", { name: /^Reopen/ })).toHaveCount(0);
  });

  test("R4.4 shows the duplicate banner again after reopening, without a reload", async ({ page, request }) => {
    // B4
    const title = unique("Renew the licence");
    const earlier = await createTask(request, title);
    const flagged = await createTask(request, title);
    expect(flagged.duplicateOf).toBe(earlier.id);
    await completeTask(request, flagged.id);
    const row = await openWork(page, flagged.id);
    await expect(row.locator(".status")).toHaveText("Done");
    await expect(row.getByText(BANNER)).toHaveCount(0);
    await setMarker(page);

    await row.getByRole("button", { name: `Reopen ${title}`, exact: true }).click();

    await expect(row.getByText(BANNER)).toBeVisible();
    await expect(row.getByRole("link")).toHaveAttribute("href", `#task-${earlier.id}`);
    await expectMarker(page);
  });

  test("R4.5 shows a title with markup as text in the Reopen button's name and runs no script", async ({ page, request }) => {
    // B5: dialogs are recorded from before the page opens
    const dialogs: Dialog[] = [];
    page.on("dialog", (dialog) => {
      dialogs.push(dialog);
      void dialog.dismiss();
    });
    const markup = "<img src=x onerror=alert(1)>";
    const task = await createTask(request, markup);
    await completeTask(request, task.id);

    const row = await openWork(page, task.id);

    await expect(row.getByRole("button", { name: `Reopen ${markup}`, exact: true })).toBeVisible();
    await expect(row.locator(".title")).toHaveText(markup);
    await expect(page.getByRole("list", { name: "Tasks" }).locator("img")).toHaveCount(0);
    const raised = await page.waitForEvent("dialog", { timeout: 1000 }).then(
      () => true,
      () => false,
    );
    expect(raised).toBe(false);
    expect(dialogs).toHaveLength(0);
  });
});
