# Plan: duplicate task detection

Spec: `specs/duplicate-detection/spec.md` (approved). Every criterion R1.1 to R9.3 is mapped below.

## Chosen design and why

The match is decided once, when a task is created, and its result is kept in a new nullable
column `tasks.duplicate_of` that holds the earlier task's ID. The column is written by the
`INSERT` in `createTask` and never updated.

The API field `duplicateOf` is not the raw column. Every task read derives it in SQL: it is
`duplicate_of` while the task itself and the earlier task are both open, and `NULL` otherwise.

- **One expression covers R5 and R6.** Completing either task makes the derived value `null` with
  no extra write (R5.1, R5.2, R6.3). The stored ID never changes, so the flag cannot move to
  another match (R5.3). The read involves no clock, so the flag does not expire (R5.4).
- **Matching is in JavaScript.** SQLite's `lower()` only folds ASCII and cannot normalise Unicode,
  so the title comparison (R2) runs in a pure function, `titleKey`. SQL narrows the candidates to
  the same list, open, and inside the window; JavaScript picks the first with the same key.
- **The matching rule has a name.** It lives in a private method `findEarlier` on `TaskStore`
  rather than inline in `createTask`, so the rule can be read and reviewed on its own. It is not
  moved to its own module: `TaskStore` already runs in memory with an injected clock, so the rule
  is tested through the store.
- **No stored title key.** A key column would need a backfill for tasks created before this
  feature (R9.2). The candidate set (one list, open, last 30 days) is small.
- **One schema path.** The column is declared only in a migration step in `openDb`, which adds it
  when `PRAGMA table_info(tasks)` does not list it. New and old databases go through the same
  code, so the two cannot drift.
- **`src/app.ts` does not change.** The route spreads the body into `createTask`, but the store's
  `INSERT` reads only `title`, `owner` and `dueDate`, so a client-sent `duplicateOf` never reaches
  the database (R6.4).
- **The page needs no new endpoint.** The earlier task is always in the same list, which the page
  has already loaded. The banner takes the title from that list. Every action ends in a full
  `refresh()` that rebuilds the rows, which is what clears the highlight (R8.3).

Time stays injected: `createTask` calls `this.now()` once and uses that value for both
`created_at` and the window cutoff. No `Date.now()` or `new Date()` is added to a query or rule.

## Edge cases decided

These are not settled by the spec. The person decided them on 2026-12-17.

1. **White space** is whatever JavaScript's `\s` and `trim()` match. That includes the spaces,
   tabs and line breaks the spec names, and also non-breaking and other Unicode spaces.
2. **"ß" and "SS" do not match.** Case is compared with `toLowerCase()`, which is not locale
   dependent and does not apply full case folding.

## Files to change

### `src/db.ts`

- `SCHEMA` does not change.
- After `db.exec(SCHEMA)` in `openDb`, call a new function:

  ```ts
  /** Adds the columns that later versions need. Safe to run on every open. */
  function migrate(db: Db): void
  ```

  It reads `PRAGMA table_info(tasks)` and, when `duplicate_of` is missing, runs
  `ALTER TABLE tasks ADD COLUMN duplicate_of INTEGER REFERENCES tasks(id)`. Rows already present
  get `NULL`. SQLite allows this with foreign keys on, because the default is `NULL`.

### `src/tasks.ts`

- `Task` gains `duplicateOf: number | null`.
- `TASK_COLUMNS` gains:

  ```sql
  CASE WHEN completed_at IS NULL THEN
    (SELECT e.id FROM tasks e WHERE e.id = tasks.duplicate_of AND e.completed_at IS NULL)
  END AS duplicateOf
  ```

  The raw `duplicate_of` is never selected. `tasks()`, `task()`, and through `task()` both
  `createTask` and `completeTask`, all use `TASK_COLUMNS`, so every returned task carries the
  field (R6).
- New exported pure function and constant:

  ```ts
  /** 30 days, exactly 720 hours. */
  export const DUPLICATE_WINDOW_MS = 720 * 60 * 60 * 1000;

  /** The form of a title used to compare it: trimmed, inner white space as one space,
   *  lower case, and one Unicode encoding (NFC). */
  export function titleKey(title: string): string
  ```

  Body: `title.trim().replace(/\s+/g, " ").normalize("NFC").toLowerCase().normalize("NFC")`.
  The second `normalize` handles letters whose lower case form decomposes.
- New private method:

  ```ts
  /** The ID of the oldest open task in the list with the same title, created at most
   *  30 days before `now`, or null. */
  private findEarlier(listId: number, title: string, now: Date): number | null
  ```

  It runs
  `SELECT id, title FROM tasks WHERE list_id = ? AND completed_at IS NULL AND created_at >= ?
  ORDER BY created_at, id`, with the cutoff
  `new Date(now.getTime() - DUPLICATE_WINDOW_MS).toISOString()`, and returns the ID of the first
  row whose `titleKey` equals `titleKey(title)`.

  `created_at` is always written by `toISOString()` (fixed width, UTC, milliseconds), so
  comparing the strings compares the instants to the millisecond (R3). The age has no upper
  bound, so a task created at the same millisecond is a match (R3.4).
- `createTask(listId: number, input: NewTask): Task` keeps its signature. It takes
  `const now = this.now()` once, calls `this.findEarlier(listId, input.title, now)` before the
  insert, and adds `duplicate_of` to the `INSERT`. `node:sqlite` is synchronous, so nothing runs
  between the lookup and the insert.

### `public/app.js`

- `refresh()` builds `const byId = new Map(tasks.map((t) => [t.id, t]))` and renders with
  `tasks.map((t) => renderTask(t, byId))`. The arrow matters: a bare `map(renderTask)` would pass
  the index as `byId`.
- `renderTask(task, byId)`: when `task.duplicateOf` is not `null` and `byId` holds that ID, append
  `<p class="banner">Possible duplicate of <a href="#task-N">TITLE</a></p>`. It is built with
  `element()` and `textContent` only, so the title is never parsed as HTML (R7.6).
- New function `showTask(id)`, called by the link's click handler after `preventDefault()`:
  removes `highlight` from every row, adds it to `#task-N`, and calls
  `scrollIntoView({ block: "center" })`. A real `<a href>` is activated by Enter, so the keyboard
  path needs no extra code (R8.1). `preventDefault` keeps the URL hash unchanged, so a reload does
  not bring the highlight back (R8.3).

### `public/style.css`

- `#tasks .banner`: full row width, a warning colour.
- `#tasks li.highlight`: an outline and a background colour.

### Not changed

`src/app.ts`, `src/server.ts`, `public/index.html`, `scripts/seed.ts`.

## Build order

1. `test-plan.md` is approved by a person; the `test-writer` subagent writes the unit and API
   tests listed below, which fail.
2. `src/db.ts`: `migrate`. R9 tests pass.
3. `src/tasks.ts`: `Task.duplicateOf` and the `TASK_COLUMNS` expression. R6.2 passes.
4. `src/tasks.ts`: `titleKey`, `DUPLICATE_WINDOW_MS`, `findEarlier`, `createTask`. The R1 to R6
   unit and API tests pass.
5. `public/app.js` and `public/style.css`. Browser tests are written and pass.
6. `npm run test:all`.

## Criteria, code and tests

Unit tests use `TaskStore` with an in-memory database and an injected clock, as in
`tests/unit/tasks.test.ts`. API tests use `app.inject`, as in `tests/api/tasks.test.ts`. Browser
tests run against the seeded database, which already holds an open "Buy milk" in "Home" created
5 days before the run; tests that need their own titles use names no other test uses.

| ID | Code that meets it | Test file | Level |
|---|---|---|---|
| R1.1 | `createTask`, `findEarlier`; 201 from the existing route | `tests/api/duplicates.test.ts` | API |
| R1.2 | `findEarlier` returns `null` with no candidate | `tests/unit/duplicates.test.ts` | unit |
| R1.3 | `findEarlier` filters on `list_id` | `tests/unit/duplicates.test.ts` | unit |
| R1.4 | `findEarlier` filters on `completed_at IS NULL` | `tests/unit/duplicates.test.ts` | unit |
| R1.5 | `findEarlier` ignores owner and due date | `tests/unit/duplicates.test.ts` | unit |
| R1.6 | page form flow unchanged: no dialog, no error shown | `tests/browser/duplicates.spec.ts` | browser |
| R2.1 | `titleKey`: `toLowerCase` | `tests/unit/duplicates.test.ts` | unit |
| R2.2 | `titleKey`: `toLowerCase` on accented letters | `tests/unit/duplicates.test.ts` | unit |
| R2.3 | `titleKey`: trim and `\s+`; saved title trimmed by `src/app.ts` | `tests/api/duplicates.test.ts` | API |
| R2.4 | `titleKey` keeps punctuation | `tests/unit/duplicates.test.ts` | unit |
| R2.5 | `titleKey` keeps accents | `tests/unit/duplicates.test.ts` | unit |
| R2.6 | `titleKey` keeps a space between words | `tests/unit/duplicates.test.ts` | unit |
| R2.7 | `titleKey`: `normalize("NFC")` | `tests/unit/duplicates.test.ts` | unit |
| R3.1 | cutoff `created_at >= now - 720 h` | `tests/unit/duplicates.test.ts` | unit |
| R3.2 | same cutoff, 1 ms past it | `tests/unit/duplicates.test.ts` | unit |
| R3.3 | same cutoff, 31 days | `tests/unit/duplicates.test.ts` | unit |
| R3.4 | no upper bound on age | `tests/unit/duplicates.test.ts` | unit |
| R4.1 | `ORDER BY created_at, id` | `tests/unit/duplicates.test.ts` | unit |
| R4.2 | order plus cutoff, oldest at exactly 720 h | `tests/unit/duplicates.test.ts` | unit |
| R4.3 | order plus cutoff, oldest 1 ms outside | `tests/unit/duplicates.test.ts` | unit |
| R4.4 | open filter skips the completed oldest | `tests/unit/duplicates.test.ts` | unit |
| R5.1 | `TASK_COLUMNS`: earlier task completed gives `NULL` | `tests/unit/duplicates.test.ts` | unit |
| R5.2 | `TASK_COLUMNS`: flagged task completed gives `NULL` | `tests/unit/duplicates.test.ts` | unit |
| R5.3 | stored ID never updated; derived `NULL` for B and C | `tests/unit/duplicates.test.ts` | unit |
| R5.4 | derived read has no time term; clock advanced 31 days | `tests/unit/duplicates.test.ts` | unit |
| R6.1 | `TASK_COLUMNS` on create and list | `tests/api/duplicates.test.ts` | API |
| R6.2 | `TASK_COLUMNS` on create, list and complete | `tests/api/duplicates.test.ts` | API |
| R6.3 | `TASK_COLUMNS` on complete | `tests/api/duplicates.test.ts` | API |
| R6.4 | store `INSERT` reads only known fields; test sends the ID of a real open task (see below) | `tests/api/duplicates.test.ts` | API |
| R7.1 | `renderTask` banner after `refresh()` | `tests/browser/duplicates.spec.ts` | browser |
| R7.2 | banner rendered from the API field on load | `tests/browser/duplicates.spec.ts` | browser |
| R7.3 | `renderTask` adds no banner when `duplicateOf` is `null` | `tests/browser/duplicates.spec.ts` | browser |
| R7.4 | `refresh()` after completing the earlier task | `tests/browser/duplicates.spec.ts` | browser |
| R7.5 | `refresh()` after completing the flagged task | `tests/browser/duplicates.spec.ts` | browser |
| R7.6 | `textContent` only | `tests/browser/duplicates.spec.ts` | browser |
| R8.1 | `showTask`: `scrollIntoView` and `.highlight`; mouse and Enter; earlier row off screen first (see below) | `tests/browser/duplicates.spec.ts` | browser |
| R8.2 | `showTask` clears other highlights first | `tests/browser/duplicates.spec.ts` | browser |
| R8.3 | `refresh()` rebuilds rows; hash unchanged | `tests/browser/duplicates.spec.ts` | browser |
| R9.1 | `migrate` on a file built with the old schema | `tests/unit/migration.test.ts` | unit |
| R9.2 | `migrate`, then `findEarlier` over an old row | `tests/unit/migration.test.ts` | unit |
| R9.3 | `migrate` is idempotent; open the file twice | `tests/unit/migration.test.ts` | unit |

Two tests need more than the table says, so that they cannot pass while the criterion is broken:

- **R6.4.** The derived `duplicateOf` is `null` whenever the stored ID does not point to an open
  task, so sending a made-up ID would pass even if the store saved it. The test first creates an
  open task with a different title in the same list, sends that task's ID as `duplicateOf` with a
  new "Buy milk", and asserts `null` in the 201 response and in the next list response.
- **R8.1.** The seeded "Home" list is short enough to fit on screen, so the test first makes the
  earlier row leave the viewport: it shrinks the viewport with `page.setViewportSize` or adds
  enough tasks below it, and asserts the earlier row is `not.toBeInViewport()`. It then activates
  the link by mouse click, and in a separate run by focusing it and pressing Enter, and each time
  asserts the row `toBeInViewport()`. "Visibly highlighted" is checked as a computed style: the
  highlighted row's outline or background differs from that of an ordinary row, so the test fails
  if `public/style.css` lacks the rule.

Browser tests are used only for R1.6 and R7 to R8, which need the page. The R9 tests build a
pre-feature database in a temporary file with the old `CREATE TABLE` text written into the test,
not imported from `src/db.ts`, so a later schema change cannot make the old database look new.

## Risks

- **Linear scan on create.** Each create reads the open tasks of the list from the last 30 days
  and compares keys in JavaScript. Fine at this scale; a large list would need a stored key and an
  index.
- **String comparison of times.** The window relies on `created_at` always being written by
  `toISOString()`. Every writer in the code does this today; a row written another way would be
  compared wrongly.
- **Highlight depends on full re-render.** R8.3 holds because `refresh()` rebuilds every row. A
  later change that updates rows in place would break it; the R8.3 browser test guards this.
- **Banner depends on the loaded list.** The title comes from the list on the page, which always
  holds the earlier task because matches are within one list.
- **Shared browser database.** Browser tests run in order against one seeded database. Each must
  use its own titles so earlier tests do not create matches for later ones.
- **Clock going backwards.** A negative age counts as inside the window. The spec allows it.

## Answers to the critique

1. **R6.4, test could pass with the value saved:** fixed. The test now sends the ID of a real
   open task and checks the create and list responses, so a stored client value would show.
2. **R8.1, earlier row already on screen and highlight unchecked:** fixed. The test now puts the
   row out of view first, checks it comes into view by mouse and by Enter, and checks the
   highlight as a computed style.
