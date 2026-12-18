# Test plan: duplicate task detection

Spec: `specs/duplicate-detection/spec.md`. Plan: `specs/duplicate-detection/plan.md`. Browser
scenarios explored by the planner: `specs/duplicate-detection/browser-scenarios.md`.

Every test title starts with the criterion ID of its row (`R3.2 does not flag ...`). Case numbers
(U = unit, A = API, B = browser) are for review only and are not part of the title.

## Conventions

- **Times.** Unit tests use `TaskStore` over `openDb()` (in memory) with an injected clock, as in
  `tests/unit/tasks.test.ts`. `T0` is `2026-01-01T09:00:00.000Z`. One day is 24 h; 30 days is
  720 h = 2 592 000 000 ms.
  - `T0 + 720 h` = `2026-01-31T09:00:00.000Z`
  - `T0 + 720 h + 1 ms` = `2026-01-31T09:00:00.001Z`
  - `T0 + 31 days` = `2026-02-01T09:00:00.000Z`
- **"Flagged"** means the returned task's `duplicateOf` equals the stated ID. **"Not flagged"**
  means `duplicateOf` is `null` (present, not `undefined`).
- **Unit store calls:** `createList(name)`, `createTask(listId, { title, owner?, dueDate? })`,
  `completeTask(id)`, `tasks(listId)`. Every case that checks a created task also checks the same
  task in `tasks(listId)`, so stored state is checked, not only the return value.
- **API calls** use `buildApp(store)` and `app.inject`, as in `tests/api/tasks.test.ts`:
  `POST /api/lists/:id/tasks` (201), `GET /api/lists/:id/tasks`, `POST /api/tasks/:id/complete`.
- **Titles with special characters** are written as JavaScript string literals: `"Caf\u00e9"` is
  "é" as one character (NFC), `"Cafe\u0301"` is "e" plus a combining acute accent (NFD).

## Unit (`tests/unit/duplicates.test.ts`, `tests/unit/migration.test.ts`)

### R1: saved and flagged

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| U1 | R1.2 | Empty list "Home" | At `T0`, create "Buy milk" in "Home" | `duplicateOf` is `null` |
| U2 | R1.2 | "Home" holds open "Buy bread" created at `T0` | At `T0 + 1 h`, create "Buy milk" | `duplicateOf` is `null` |
| U3 | R1.3 | Lists "Home" and "Work"; open "Buy milk" A in "Home" at `T0` | At `T0 + 1 h`, create "Buy milk" in "Work" | `duplicateOf` is `null`; A's `duplicateOf` is `null` |
| U4 | R1.4 | "Home" holds "Buy milk" A created at `T0`, completed at `T0 + 1 h`; no other task | At `T0 + 2 h`, create "Buy milk" in "Home" | `duplicateOf` is `null` |
| U5 | R1.5 | "Home" holds open "Send the report" A, owner "Ana", due `2027-01-15`, created at `T0` | At `T0 + 1 h`, create "Send the report", owner "Sam", due `2027-02-01` | `duplicateOf` is A's ID; owner "Sam" and due `2027-02-01` saved as sent |
| U6 | R1.5 | "Home" holds open "Send the report" A, owner `null`, due `null`, at `T0` | At `T0 + 1 h`, create "Send the report", owner "Sam", due `2027-02-01` | `duplicateOf` is A's ID |

### R2: same title

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| U7 | R2.1 | Open "Buy milk" A at `T0` | At `T0 + 1 h`, create "BUY Milk" | `duplicateOf` is A's ID; saved title is "BUY Milk" |
| U8 | R2.2 | Open "Été à Paris" A (NFC) at `T0` | At `T0 + 1 h`, create "ÉTÉ À PARIS" (NFC) | `duplicateOf` is A's ID; saved title is "ÉTÉ À PARIS" |
| U9 | R2.3 | Open "Buy milk" A at `T0` | At `T0 + 1 h`, call the store with `"buy  \tmilk"` (two spaces then a tab inside) | `duplicateOf` is A's ID; saved title is exactly `"buy  \tmilk"` |
| U10 | R2.3 | Open "Buy milk" A at `T0` | At `T0 + 1 h`, create `"Buy\nmilk"` (line break inside) | `duplicateOf` is A's ID |
| U11 | R2.3 | Open `"Buy  milk"` A (two spaces) at `T0` | At `T0 + 1 h`, create "Buy milk" (one space) | `duplicateOf` is A's ID (the rule applies to the earlier title too) |
| U12 | R2.3 | Open "Buy milk" A at `T0` | At `T0 + 1 h`, create `"Buy\u00a0milk"` (non-breaking space) | `duplicateOf` is A's ID (plan, edge case 1: `\s` includes Unicode spaces) |
| U13 | R2.4 | Open "Buy milk" at `T0` | At `T0 + 1 h`, create "Buy milk." | `duplicateOf` is `null` |
| U14 | R2.5 | Open "Café" (NFC) at `T0` | At `T0 + 1 h`, create "Cafe" | `duplicateOf` is `null` |
| U15 | R2.5 | Open "Cafe" at `T0` | At `T0 + 1 h`, create "Café" (NFC) | `duplicateOf` is `null` |
| U16 | R2.6 | Open "Buy milk" at `T0` | At `T0 + 1 h`, create "Buymilk" | `duplicateOf` is `null` |
| U17 | R2.7 | Open `"Caf\u00e9"` A at `T0` | At `T0 + 1 h`, create `"Cafe\u0301"` | `duplicateOf` is A's ID; saved title is exactly `"Cafe\u0301"` (not normalised) |
| U18 | R2.7 | Open `"Cafe\u0301"` A at `T0` | At `T0 + 1 h`, create `"Caf\u00e9"` | `duplicateOf` is A's ID |
| U19 | R2.7 | Open `"CAF\u00c9"` A at `T0` | At `T0 + 1 h`, create `"cafe\u0301"` | `duplicateOf` is A's ID (case and encoding together) |
| U20 | R2.1 | Open "Straße" at `T0` | At `T0 + 1 h`, create "STRASSE" | `duplicateOf` is `null` (plan, edge case 2: no full case folding) |

### R3: the 30-day window

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| U21 | R3.1 | Open "Buy milk" A created at `T0` | At `T0 + 720 h`, create "Buy milk" | `duplicateOf` is A's ID |
| U22 | R3.2 | Open "Buy milk" A created at `T0` | At `T0 + 720 h + 1 ms`, create "Buy milk" | `duplicateOf` is `null` |
| U23 | R3.3 | Open "Buy milk" A created at `T0` | At `T0 + 31 days`, create "Buy milk" | `duplicateOf` is `null` |
| U24 | R3.4 | Open "Buy milk" A created at `T0` | At `T0` (same millisecond), create "Buy milk" | `duplicateOf` is A's ID |
| U25 | R3.1 | Open "Buy milk" A created at `T0` | At `T0 + 720 h - 1 ms`, create "Buy milk" | `duplicateOf` is A's ID |

### R4: the link points to the oldest match

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| U26 | R4.1 | Open "Buy milk" A at `T0`, open "Buy milk" B at `T0 + 1 h` | At `T0 + 2 h`, create "Buy milk" C | C's `duplicateOf` is A's ID |
| U27 | R4.1 | Open "Buy milk" A and B, both created at `T0` (A first) | At `T0`, create "Buy milk" C | C's `duplicateOf` is A's ID (same millisecond: the one created first) |
| U28 | R4.2 | Open "Buy milk" A at `T0`, open "Buy milk" B at `T0 + 20 days` | At `T0 + 720 h` (A exactly 30 days old, B 10 days), create C | C's `duplicateOf` is A's ID |
| U29 | R4.3 | Open "Buy milk" A at `T0`, open "Buy milk" B at `T0 + 20 days + 1 ms` | At `T0 + 720 h + 1 ms` (A 30 days + 1 ms old, B 10 days), create C | C's `duplicateOf` is B's ID |
| U30 | R4.4 | "Buy milk" A at `T0`, completed at `T0 + 2 h`; open "Buy milk" B at `T0 + 1 h` | At `T0 + 3 h`, create C | C's `duplicateOf` is B's ID |
| U31 | R4.1 | Open "Buy milk" A at `T0`; B "BUY MILK" at `T0 + 1 h` (flagged, earlier A) | At `T0 + 2 h`, create "buy milk" C | C's `duplicateOf` is A's ID, not B's (a flagged task can be a match, but the oldest wins) |
| U32 | R4.4 | "Buy milk" A at `T0`, completed at `T0 + 2 h`; open "Buy milk" B at `T0 + 1 h` (flagged, earlier A, so `duplicateOf` now `null`) | At `T0 + 3 h`, create C | C's `duplicateOf` is B's ID (a flagged task is a match) |

### R5: the flag lasts only while both tasks are open

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| U33 | R5.1 | A "Buy milk" at `T0`; B "Buy milk" at `T0 + 1 h`, flagged with A | Complete A | `completeTask(A)` returns `duplicateOf` `null`; in `tasks(list)` B is still open and its `duplicateOf` is `null` |
| U34 | R5.2 | A and flagged B as in U33 | Complete B | `completeTask(B)` returns `duplicateOf` `null`; in `tasks(list)` B's `duplicateOf` is `null` and A's is `null` |
| U35 | R5.3 | A at `T0`; B at `T0 + 1 h` and C at `T0 + 2 h`, both "Buy milk", both flagged with A | Complete A | In `tasks(list)` B's and C's `duplicateOf` are both `null`; C's is not B's ID |
| U36 | R5.4 | A at `T0`; B at `T0 + 1 h`, flagged with A | Set the clock to `T0 + 31 days`, then read `tasks(list)` | B's `duplicateOf` is still A's ID |
| U37 | R5.4 | As U36 | Set the clock to `T0 + 31 days`, then create an unrelated task "Buy bread" in the list and read `tasks(list)` | B's `duplicateOf` is still A's ID (a later write does not re-evaluate the flag) |

### R9: existing data (`tests/unit/migration.test.ts`)

Each case writes a pre-feature database to a new temporary file, using this schema text copied
into the test (not imported from `src/db.ts`), with `PRAGMA foreign_keys = ON`:

```sql
CREATE TABLE lists (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY,
  list_id INTEGER NOT NULL REFERENCES lists(id),
  title TEXT NOT NULL,
  owner TEXT,
  due_date TEXT,
  created_at TEXT NOT NULL,
  completed_at TEXT
);
```

Rows are inserted with raw SQL and ISO times (`toISOString()` form). The file is then opened with
`openDb(path)` and a `TaskStore` with an injected clock.

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| U38 | R9.1 | Old file: lists "Home", "Work"; in "Home" two open "Buy milk" (one with owner and due date), one completed task; one task in "Work" | `openDb(path)`, read `lists()` and `tasks()` of each list | Every list and task present, every field equal to the inserted value; `duplicateOf` is `null` on both "Buy milk" tasks and on every other task |
| U39 | R9.2 | Old file: "Home" with one open "Buy milk" A created at `T0` | Open with the clock at `T0 + 1 day`; create "Buy milk" in "Home" | New task's `duplicateOf` is A's ID |
| U40 | R9.2 | Old file: "Home" with one open "Buy milk" A created at `T0` | Open with the clock at `T0 + 720 h + 1 ms`; create "Buy milk" | `duplicateOf` is `null` (old rows obey the same window) |
| U41 | R9.3 | Old file: "Home" with one open "Buy bread" A | Open, complete A, create "Buy milk"; close; open the file again; complete "Buy milk"; create "Buy eggs" | Every call succeeds; after the second open all three tasks are present with the right `completedAt`; opening twice raises no error (`duplicate_of` is added once) |
| U42 | R9.3 | Old file: "Home" with one open "Buy bread" A. A second process has the file open and is part-way through the same upgrade: it has added `duplicate_of` inside a transaction it has not yet committed, and commits 300 ms later (added after review: two programs opening an old file at once) | `openDb(path)` in the test process while the second process still holds its transaction; then create "Buy milk" | `openDb` raises no error and returns after the second process has committed; "Buy milk" is created with `duplicateOf` `null`; the `tasks` table has exactly one `duplicate_of` column |

## API (`tests/api/duplicates.test.ts`)

Each case builds a fresh in-memory store with an injected clock and one list "Home" (and "Work"
where stated).

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| A1 | R1.1 | `POST` "Buy milk" to "Home" → A | `POST` "Buy milk" to "Home" | Status 201; body `duplicateOf` is A's ID; `GET` "Home" returns both A and the new task, A's `duplicateOf` `null` |
| A2 | R2.3 | `POST` "Buy milk" → A | `POST` title `"  buy  \tmilk  "` (two leading spaces; two spaces and a tab inside; two trailing spaces) | 201; `duplicateOf` is A's ID; `title` is exactly `"buy  \tmilk"` in the body and in `GET` |
| A3 | R6.1 | `POST` "Buy milk" → A | `POST` "Buy milk" → B, then `GET` "Home" | B's create body and B's entry in `GET` both have `duplicateOf` = A's ID |
| A4 | R6.2 | Empty "Home" | `POST` "Buy milk" → A; `GET` "Home"; `POST /api/tasks/A/complete` | All three bodies have the key `duplicateOf` (checked with `toHaveProperty`) and its value is `null` |
| A5 | R6.2 | A "Buy milk" and flagged B "Buy milk" | `GET` "Home" | A (the earlier, not itself flagged) has `duplicateOf` present and `null` |
| A6 | R6.3 | A "Buy milk" and flagged B | `POST /api/tasks/B/complete` | 200; body `duplicateOf` is `null`, `completedAt` set; `GET` shows B `null` and A `null` |
| A7 | R5.1 | A and flagged B | `POST /api/tasks/A/complete` (the earlier task), then `GET` | B's `duplicateOf` is `null` |
| A8 | R6.4 | Open "Buy bread" X in "Home" | `POST` "Buy milk" with body `{ title: "Buy milk", duplicateOf: X.id }` | 201; body `duplicateOf` is `null`; in the next `GET` the new task's `duplicateOf` is `null` |
| A9 | R6.4 | Empty "Home" | `POST` "Buy milk" with `duplicateOf: 999` | 201; `duplicateOf` is `null` (an unknown field is not rejected) |
| A10 | R1.3 | "Buy milk" in "Home" | `POST` "Buy milk" to "Work" | 201; `duplicateOf` is `null` |

## Browser (`tests/browser/duplicates.spec.ts`)

Playwright seeds the database **once per run** (`playwright.config.ts`, `webServer`) and runs the
tests in order with one worker. The seed holds, in "Home": open "Buy milk" (created 5 days before
the run), open "Clean the gutters" (31 days before), completed "Water the plants"; in "Work":
open "Send the report". Only B2 uses the seeded "Buy milk", and no test completes it. Every
other test uses titles no other test uses, so the order of tests does not change their outcome.

Locators: the form fields by label ("Title", "Owner", "Due date"), the "Add task" button, the
"List" select, rows as `li` inside the list labelled "Tasks", the complete button by its name
"Complete <title>". The banner is located inside its row by the text "Possible duplicate of" and
its link by role `link`. "No reload" means a marker set with `page.evaluate` on `window` before
the action is still there after it. "Highlighted" is checked as in plan.md: the row's computed
`outline` or `background-color` differs from that of an ordinary row in the same list.

| # | ID | Starting situation | Action | Expected result |
|---|---|---|---|---|
| B1 | R1.6 | "Home" with open "Feed the cat" added through the page; a `dialog` listener records any dialog | Type "Feed the cat" in Title, click "Add task" once | A second "Feed the cat" row appears; no dialog was raised; the error box (role `alert`) stays hidden; the Title field is empty; after a reload both rows are still listed |
| B2 | R7.1 | Seeded open "Buy milk" in "Home"; no-reload marker set | Add "buy milk" through the page | The new "buy milk" row contains "Possible duplicate of Buy milk"; inside it a link named exactly "Buy milk" (the earlier title, not "buy milk"); the marker is still set; the seeded "Buy milk" row has no banner |
| B3 | R7.1 | "Home" with open "Été à Paris" added through the page | Add "ÉTÉ À PARIS" | The new row's banner link text is exactly "Été à Paris" |
| B4 | R7.2 | "Home" with "Book the plumber" added twice through the page; the second row (`li#task-N`) has the banner | Reload the page | The banner is on `li#task-N`, its link reads "Book the plumber"; the first "Book the plumber" row has no banner |
| B5 | R7.3 | Seeded data (after the earlier tests) | Look at the seeded rows "Clean the gutters" and "Water the plants" in "Home", then "Send the report" in "Work" | None of them contains "Possible duplicate of" or a link |
| B6 | R7.3 | Seeded open "Clean the gutters", created 31 days before the run (outside the window) | Add "Clean the gutters" in "Home" | The new row has no banner |
| B7 | R7.3 | Seeded "Water the plants", completed | Add "Water the plants" in "Home" | The new row has no banner |
| B8 | R7.3 | Seeded open "Buy milk" in "Home" | Select "Work", add "Buy milk" | The new "Work" row has no banner |
| B9 | R7.3 | "Home" with open "Mop the floor" added through the page | Add "Mop the floor." | The new row has no banner |
| B10 | R7.4 | "Home" with "Call the bank" added twice; the second row has the banner; marker set | Click "Complete Call the bank" in the **first** row | The first row shows "Done"; the second row has no banner and still has its Complete button; marker still set |
| B11 | R7.4 | "Home" with "Pay the rent" added three times (A, B, C); B and C have the banner, both linking "Pay the rent" | Complete A | Neither B nor C has a banner (C does not now point at B); marker still set |
| B12 | R7.5 | "Home" with "Order stamps" added twice; the second row has the banner; marker set | Click the Complete button in the **second** row | The second row shows "Done" and has no banner; the first row is still open; marker still set |
| B13 | R7.6 | A `dialog` listener records any dialog | Add `<img src=x onerror=alert(1)>` through the page, then add it again | The second row's banner link has text content exactly `<img src=x onerror=alert(1)>`; the list labelled "Tasks" holds no `img` element; after waiting 1 s no dialog was recorded |
| B14 | R8.1 | Viewport 1280 × 400. Through `request`: "Water the lawn" in "Home", then 20 fillers "Filler B14-1" to "-20", then "Water the lawn" again. Page opened at `/` | Scroll the banner link into view; check the first "Water the lawn" row is `not.toBeInViewport()`; **click** the link | The first "Water the lawn" row is `toBeInViewport()` and highlighted; the second row is not highlighted; exactly one highlighted row |
| B15 | R8.1 | As B14 with title "Rake the leaves" and fillers "Filler B15-n" | `focus()` the banner link; check the first row is `not.toBeInViewport()`; press **Enter** | The first "Rake the leaves" row is in view and highlighted; exactly one highlighted row |
| B16 | R8.2 | "Home" with "Alpha task", "Beta task", "Alpha task", "Beta task" added in that order | Click the banner link in the second "Alpha task" row, then the one in the second "Beta task" row | After the first click only the first "Alpha task" row is highlighted; after the second only the first "Beta task" row is; exactly one highlighted row each time |
| B17 | R8.3 | "Fix the tap" added twice; the link clicked, so the first row is highlighted | Add "Fix the sink" | No row is highlighted |
| B18 | R8.3 | "Dry the car" added, then "Wash the car" twice; the link clicked, so the first "Wash the car" row is highlighted | Click "Complete Dry the car" (a row that is not highlighted) | No row is highlighted |
| B19 | R8.3 | "Paint the fence" added twice; the link clicked, so the first row is highlighted | Complete the highlighted (first) "Paint the fence" row | No row is highlighted |
| B20 | R8.3 | "Hang the shelf" added twice; the link clicked, so the first row is highlighted | Select "Work", then select "Home" again | No row is highlighted in "Work", nor in "Home" after switching back |
| B21 | R8.3 | "Sweep the porch" added twice; the link clicked, so the first row is highlighted | Check the URL; reload the page | The URL is unchanged by the click (no `#task-N`); after the reload no row is highlighted and the banner is still on the second row |

### Changes from the planner's scenarios (`browser-scenarios.md`)

- **One seed per run, not per test.** The planner assumed a fresh seed before each scenario. The
  config seeds once, so its scenarios that complete the seeded "Buy milk" (2.6, 2.7, 2.8, 2.9,
  3.5) would break later tests. They now use their own titles; only B2 uses "Buy milk".
- **One file.** The planner split the tests over three files under `tests/browser/duplicate-detection/`;
  plan.md names `tests/browser/duplicates.spec.ts`.
- **R8.1 setup.** The planner added 30 fillers through the form and scrolled down first. Fillers
  are now created through the API before the page opens (faster), and the off-screen check is
  made *after* the link is scrolled into view or focused, just before activation, so it cannot
  pass on a row that the scrolling already revealed.
- **Highlight check** follows plan.md (computed style against an ordinary row), not "an agreed
  class".
- **R7.3 uses the seed's own edge cases:** "Clean the gutters" is 31 days old (outside the
  window) and "Water the plants" is completed. These replace the planner's 2.6, which completed
  the seeded "Buy milk". The planner's 2.3 (another list) moves from R7.1 to R7.3, where its
  expected result belongs.
- **Dropped:** 1.2 (it repeats 1.1), the planner's whole-page check for no banner (later tests
  add banners, so it only holds when run first), the "focus indicator" check and the second Enter
  in 3.2 (not in the spec), and 3.8 (an already visible row; not a criterion, and B16 to B21
  highlight visible rows anyway).
- **R7.1 accents (B3)** keeps one space between words. The planner's version stored extra inner
  spaces, which the page collapses visually, so the check would depend on whether it read text
  content or rendered text.
- **B21** adds the plan's check that the URL hash does not change.

## Not tested, and why

- **`titleKey` and `findEarlier` called directly.** `findEarlier` is private, and plan.md tests
  the rule through the store. Every R2 case reaches `titleKey` through `createTask`.
- **The window in the browser.** The browser cannot control the clock. The exact edges (R3) are
  unit cases; B6 only checks a task 31 days old.
- **Performance of the linear scan on create** (plan risk). Not a criterion; the data is small.
- **A clock that goes backwards** (negative age). The plan says the spec allows it to count as a
  match; no criterion states it, so no test fixes that behaviour.
- **Rows whose `created_at` is not in `toISOString()` form** (plan risk). Every writer in the code
  uses `toISOString()`; the R9 cases insert old rows in that form, as the old code wrote them.
- **Concurrent creates.** `node:sqlite` is synchronous and the server is one process; there is no
  way two creates interleave.
- **Out of scope in the spec** (blocking, dismissing, moving the flag, near matches, cross-list
  matching, merging, changing the window): nothing to build, so nothing to test. R2.4 to R2.6,
  R1.3 and R5.3 already check that near matches, other lists and moving the flag do not happen.
- **Locale-sensitive case rules** beyond "ß" (for example Turkish dotted I). The plan picks
  `toLowerCase()`; only the "ß" decision was made explicitly.
