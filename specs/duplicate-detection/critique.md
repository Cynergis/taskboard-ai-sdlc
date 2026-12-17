Verdict: revise

1. **R6.4**: the planned test could pass even if the store saved the client's value. Plan table row R6.4 and section `src/tasks.ts` / `TASK_COLUMNS`.
   - The client never sees the raw `duplicate_of` column. It sees a value worked out on read, which is `NULL` unless the stored ID points to an open task.
   - If the test sends a made-up value such as `duplicateOf: 999`, the derived field reads `null` whether or not the value reached the column. A later change that passes `input.duplicateOf` into the `INSERT` would not be caught.
   - The plan's claim that the route spreads the body into `createTask` but the `INSERT` uses only `title`, `owner` and `dueDate` is correct (`src/app.ts:59`, `src/tasks.ts:62-64`). The problem is only that the test would not detect a regression.
   - **Smallest fix:** in the R6.4 test, first create an open task with a different title in the same list. Send that task's ID as `duplicateOf`. Assert `null` both in the 201 response and in the next list response.

2. **R8.1**: the planned browser test does not set up an earlier task that is off screen, so it could pass while scrolling is broken. Plan table row R8.1 and the browser test notes under "Criteria, code and tests".
   - Browser tests run against the seeded database (`scripts/seed.ts`). "Home" holds only four tasks, with "Buy milk" first, in a Desktop Chrome viewport (`playwright.config.ts:12`).
   - So the earlier task's row is already visible. A test that checks it is in view after the click passes even if `scrollIntoView` is never called.
   - The test also does not say how it checks that the row is "visibly highlighted". If it only checks for the `highlight` class, it passes even when `public/style.css` has no matching rule.
   - **Smallest fix:** state in the plan that the R8.1 test does both of these:
     - Before the click, it adds enough tasks or shrinks the viewport (`page.setViewportSize`), then asserts that the earlier row is `not.toBeInViewport()`. After a mouse click, and separately after Enter, it asserts `toBeInViewport()`.
     - It checks a computed style difference, such as outline or background, between the highlighted row and an ordinary row.

The rest of the plan checks out against the code:
- Every write sets `created_at` with `toISOString()`.
- `task()` is used by both `createTask` and `completeTask`.
- The `ALTER TABLE ... REFERENCES` with a `NULL` default works with foreign keys on.
- The outer `tasks.duplicate_of` in the subquery points at the right table, because the inner table is aliased `e`.
- The window, oldest-match and open-only rules cover R3 and R4 at their boundaries.

I found no work outside the spec.
