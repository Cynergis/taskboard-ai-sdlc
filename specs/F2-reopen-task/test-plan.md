# Test plan: reopen a completed task

Spec: `specs/F2-reopen-task/spec.md`. Plan: `specs/F2-reopen-task/plan.md`.

Every test title starts with the criterion ID of its row (`R1.3 records the second ...`). Case
numbers (U = unit, A = API, B = browser) are for review only and are not part of the title.

## Conventions

- **Times.** `T0` is `2026-01-01T09:00:00.000Z`. Unit and API tests use `TaskStore` over `openDb()`
  (in memory) with an injected clock, as in `tests/api/duplicates.test.ts`. The clock moves forward
  by one hour before each later step, so no two steps share a time.
- **Unit store calls:** `createList(name)`, `createTask(listId, { title, owner?, dueDate? })`,
  `completeTask(id)`, `reopenTask(id)`, `tasks(listId)`, `task(id)`.
- **API calls** use `buildApp(store)` and `app.inject`: `POST /api/lists/:id/tasks` (201),
  `GET /api/lists/:id/tasks`, `POST /api/tasks/:id/complete`, `POST /api/tasks/:id/reopen`. The
  reopen request is sent without a payload.
- **"Flagged with X"** means `duplicateOf` equals X's ID. **"Not flagged"** means `duplicateOf` is
  `null` (present, not `undefined`).
- **Stored state.** A case that checks a returned task also checks the same task as the list
  returns it.

## API (`tests/api/reopen.test.ts`)

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| A1 | R1.1 | "Home" holds "Call the bank" A, completed | `POST /api/tasks/<A>/reopen` | Status 200; the body is A with `completedAt` `null` |
| A2 | R1.2 | "Home" holds "Call the bank" A with owner "Ana" and due `2027-01-15`, created at `T0`, completed at `T0 + 1 h` | At `T0 + 2 h`, reopen A, then list "Home" | The listed A has `completedAt` `null`; its `id`, `listId`, `title`, `owner`, `dueDate` and `createdAt` equal those returned when it was created |
| A3 | R1.3 | A created at `T0`, completed at `T0 + 1 h`, reopened at `T0 + 2 h` | At `T0 + 3 h`, complete A | `completedAt` is `2026-01-01T12:00:00.000Z` in the response and in the list |
| A4 | R1.4 | "Home" holds A, B, C in that order, B completed; "Work" holds D completed | Reopen B, then list both | "Home" lists A, B, C in the same order; A and C equal what they were before; D in "Work" equals what it was before, still completed |
| A5 | R2.1 | "Home" holds open A, never completed | `POST /api/tasks/<A>/reopen` | Status 200; the body equals A as it was; the listed A equals A as it was, `completedAt` `null` |
| A6 | R2.1 | A completed, then reopened | Reopen A a second time | Status 200; the body equals the first reopen's body |
| A7 | R2.2 | No task with ID 999999 | `POST /api/tasks/999999/reopen` | Status 404; the body is exactly `{ "error": "Task not found" }` |
| A8 | R2.3 | "Home" holds A completed and B open | `POST /api/tasks/abc/reopen` | Status 400; the list equals what it was before, A still completed |
| A9 | R3.1 | A open; B created with the same title, flagged with A; B completed | `POST /api/tasks/<B>/reopen` | Status 200; the body's `duplicateOf` is A's ID |

## Unit (`tests/unit/reopen.test.ts`)

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| U1 | R3.1 | "Buy milk" A open; "Buy milk" B flagged with A, then completed | `reopenTask(B)` | The returned B is open and flagged with A; so is B in `tasks(list)` |
| U2 | R3.2 | A open; B flagged with A; A completed. Checked first: B is not flagged | `reopenTask(A)` | B in `tasks(list)` is flagged with A again; A is open and not flagged |
| U3 | R3.2 | A open; B and C both flagged with A; A completed | `reopenTask(A)` | B and C are both flagged with A |
| U4 | R3.3 | A open; B flagged with A; A completed, then B completed | `reopenTask(B)` | The returned B has `completedAt` `null` and is not flagged; A is still completed |
| U5 | R3.4 | In this order: "Buy milk" A created; A completed; "Buy milk" B created, not flagged | `reopenTask(A)` | A has `completedAt` `null`; A and B are both not flagged, in the return value and in `tasks(list)` |

## Browser (`tests/browser/reopen.spec.ts`)

The browser tests share one database for the whole run, seeded once, with one worker. These rules
keep the new tests from disturbing the first feature's tests, and from depending on the order in
which files run:

1. Every task is created by the test itself, through the API (`request`), in the list "Work".
   No test completes or reopens a seeded task.
2. A row is found by its `li#task-<id>`, with the ID the API returned, never by its title.
3. Titles end with a random suffix, except in B5, whose title the spec fixes.
4. The test waits for the first list to be drawn, selects "Work", then waits for its own row.
5. A check that something is absent comes after a check that something is present.
6. The status is read from `.status`, and button names are matched exactly.

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| B1 | R4.1 | "Work" holds a task created and completed by the test | Open the page, select "Work" | Its row's `.status` reads "Done"; the row has a button whose accessible name is exactly "Reopen " + the title, and whose visible text is exactly `Reopen` |
| B2 | R4.2 | As B1; a marker is set on `window` | Click the "Reopen" button | The row shows a button named exactly "Complete " + the title, whose visible text is exactly `Complete`; then `.status` has count 0, no "Reopen" button is in the row, the error box is hidden, and the marker is still there |
| B3 | R4.3 | "Work" holds an open task created by the test | Open the page, select "Work" | Its row shows its "Complete" button and no button whose name starts with "Reopen" |
| B4 | R4.4 | "Work" holds A open and B with the same title, flagged with A; B completed. Checked first: B's row has no banner. A marker is set | Click B's "Reopen" button | B's row shows "Possible duplicate of" with a link whose `href` is `#task-<A>`; the marker is still there |
| B5 | R4.5 | "Work" holds a completed task titled `<img src=x onerror=alert(1)>`; dialogs are recorded from before the page opens | Open the page, select "Work" | The row's "Reopen" button has the accessible name "Reopen " + that title, as text; the list holds no `img`; no dialog opened after 1 s |

## Not tested, and why

- A reopened task being matched again by a new task: outside this spec (plan, "Decided outside
  the criteria").
- The highlight and keyboard focus after reopening: no criterion in either spec.
- IDs `0`, `-1` and `1.5`: the spec asks only for an ID that is not a whole number. `abc` is the
  case it names.
