# Plan: reopen a completed task

Spec: `specs/F2-reopen-task/spec.md` (merged). Test plan: `specs/F2-reopen-task/test-plan.md`.
Every criterion R1.1 to R4.5 is mapped below, and the work is cut into three tasks.

## Chosen design and why

Three designs were compared: the smallest change, the cleanest structure and a pragmatic balance.
The person chose the pragmatic one.

- **One store method.** `TaskStore.reopenTask(id: number): Task | undefined` in `src/tasks.ts`
  runs `UPDATE tasks SET completed_at = NULL WHERE id = ?` with the ID as a parameter, then
  returns `this.task(id)`. An unknown ID gives `undefined`. It writes no other column, does not
  read the clock and does not call `findEarlier`.
- **One route.** `POST /api/tasks/:id/reopen` in `src/app.ts`, shaped like the complete route:
  `schema: { params: idParams }`, the task with status 200, or status 404 with the body
  `{ "error": "Task not found" }`. A non-numeric ID is refused with 400 by the schema, before the
  store is called.
- **One button.** In `public/app.js`, a function `taskButton(task, label, action)` builds a button
  with the text `label`, the accessible name `label` + space + the task's title, and a click that
  posts `{}` to `/api/tasks/<id>/<action>` and then calls `refresh()`, inside `run()`. An open row
  gets `taskButton(task, "Complete", "complete")`. A completed row keeps its "Done" status and
  gets `taskButton(task, "Reopen", "reopen")` after it.
- **The duplicate flag needs no new code.** `duplicateOf` is worked out on every read from the
  stored `duplicate_of` and the two `completed_at` values (`TASK_COLUMNS` in `src/tasks.ts`).
  Clearing `completed_at` is enough for R3. Nothing writes `duplicate_of` after creation.
- **The working complete code in the store and the API is left alone.** The cleanest design moved
  it onto shared helpers for two callers only. On the page the two buttons share one function,
  because they would otherwise be copies.
- **No change** to `src/db.ts`, `public/index.html`, `public/style.css` or `scripts/seed.ts`.

Time stays injected. `reopenTask` needs no time, so no `Date.now()` or `new Date()` is added.

## Decided outside the criteria

- **A reopened task can be an earlier task again.** A new task with the same title can match a
  reopened task whose `createdAt` is inside the window. This follows the definitions of
  `specs/duplicate-detection/spec.md`, and no code is added for it.
- **Reopening an earlier task** brings the flag back on every open task that points to it.
- **A highlighted row** loses its highlight on reopen, because the list is drawn again, as it does
  on complete. Neither spec has a criterion for it, so no code and no test are added.
- **Keyboard focus** is lost after the click, as with "Complete" today. Unchanged.

## Criteria, files and tests

| ID | Files to change | Test file |
|---|---|---|
| R1.1 | `src/tasks.ts`, `src/app.ts` | `tests/api/reopen.test.ts` |
| R1.2 | `src/tasks.ts`, `src/app.ts` | `tests/api/reopen.test.ts` |
| R1.3 | `src/tasks.ts`, `src/app.ts` | `tests/api/reopen.test.ts` |
| R1.4 | `src/tasks.ts`, `src/app.ts` | `tests/api/reopen.test.ts` |
| R2.1 | `src/tasks.ts`, `src/app.ts` | `tests/api/reopen.test.ts` |
| R2.2 | `src/app.ts` | `tests/api/reopen.test.ts` |
| R2.3 | `src/app.ts` | `tests/api/reopen.test.ts` |
| R3.1 | none: the existing read rule | `tests/unit/reopen.test.ts`, `tests/api/reopen.test.ts` |
| R3.2 | none: the existing read rule | `tests/unit/reopen.test.ts` |
| R3.3 | none: the existing read rule | `tests/unit/reopen.test.ts` |
| R3.4 | none: the existing read rule | `tests/unit/reopen.test.ts` |
| R4.1 | `public/app.js` | `tests/browser/reopen.spec.ts` |
| R4.2 | `public/app.js` | `tests/browser/reopen.spec.ts` |
| R4.3 | `public/app.js` | `tests/browser/reopen.spec.ts` |
| R4.4 | `public/app.js` | `tests/browser/reopen.spec.ts` |
| R4.5 | `public/app.js` | `tests/browser/reopen.spec.ts` |

The tests are in new files. The first feature's test files use the same criterion IDs, so naming
them here would let its tests count for this feature.

## Tasks

One task is one commit. Its subject starts with the task, and its own tests pass when it is done.

### T1: the store method and the route

Covers R1.1, R1.2, R1.3, R1.4, R2.1, R2.2 and R2.3.

- Files: `src/tasks.ts`, `src/app.ts`, `tests/api/reopen.test.ts`.
- Seven criteria is more than a few, but they come from the same lines: one statement and one
  route. A smaller task would leave a route without its store method, or the reverse.
- Done when `tests/api/reopen.test.ts` passes for R1 and R2, and `npm test` passes.

### T2: the duplicate flag after reopening

Covers R3.1, R3.2, R3.3 and R3.4. Waits for T1.

- Files: `tests/unit/reopen.test.ts`, and the R3.1 case of `tests/api/reopen.test.ts`.
- Tests only: the rule already exists. Before T1 these tests fail because `reopenTask` does not
  exist. If one fails after T1, the product is wrong, and the correction is a `T1 fix` commit.
- Done when `tests/unit/reopen.test.ts` and `tests/api/reopen.test.ts` pass.

### T3: the Reopen button

Covers R4.1, R4.2, R4.3, R4.4 and R4.5. Waits for T1.

- Files: `public/app.js`, `tests/browser/reopen.spec.ts`.
- Moves the "Complete" button onto `taskButton`. The existing browser tests that click "Complete"
  must still pass.
- Done when `npm run test:all` passes.

## Risks

- **The browser tests share one database for the whole run**, seeded once. The rules that keep
  the new tests reliable are in the test plan, under "Browser".
- **R4.3 passes before any code**, since no row has a "Reopen" button today. It guards against a
  button on the wrong rows.
- **R2.2 would pass before any code on the status alone**, since an unknown route also answers 404.
  The test checks the exact body.
