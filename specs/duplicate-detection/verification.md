# Verification: duplicate task detection

Checked against the spec only. API criteria for R1–R6 were exercised over HTTP against `buildApp` with an
in-memory database and a controlled clock (`.verify/api.ts`), each in a fresh list. R1.5 was also checked
against the seeded running app on port 4300 (`evidence/r1-5-running-app.json`). Page criteria (R1.6, R7, R8)
were checked in Chromium against the seeded running app on port 4300 (`.verify/browser.mjs`). R9 used
database files made with the schema of `origin/main:src/db.ts`, then opened by the new version (`.verify/r9.ts`).
No page errors were raised during the browser run (`evidence/browser-page-errors.json`).

| ID | Result | Evidence | What was seen |
|---|---|---|---|
| R1.1 | PASS | evidence/r1-1.json | Second "Buy milk" POST returned 201 with `duplicateOf` equal to the first task's ID; the list GET returned both tasks. |
| R1.2 | PASS | evidence/r1-2.json | "Buy milk" created in an empty list returned 201 with `duplicateOf: null`. |
| R1.3 | PASS | evidence/r1-3.json | With open "Buy milk" in Home, "Buy milk" created in Work returned `duplicateOf: null`. |
| R1.4 | PASS | evidence/r1-4.json | After the only "Buy milk" was completed, a new "Buy milk" returned `duplicateOf: null`. |
| R1.5 | PASS | evidence/r1-5.json | "Send the report" by Sam due 2027-02-01 was flagged against the one by Ana due 2027-01-15; also on the seeded running app (evidence/r1-5-running-app.json: new task 22 has `duplicateOf: 3`). |
| R1.6 | PASS | evidence/r1-6.json | Adding "buy milk" on the page with an open "Buy milk" added one row; no dialog appeared and no error was shown (screen: evidence/r1-6.png). |
| R2.1 | PASS | evidence/r2-1.json | "BUY Milk" returned `duplicateOf` equal to the ID of "Buy milk". |
| R2.2 | PASS | evidence/r2-2.json | "ÉTÉ À PARIS" returned `duplicateOf` equal to the ID of "Été à Paris". |
| R2.3 | PASS | evidence/r2-3.json | Title "  buy  \tmilk  " was flagged against "Buy milk" and saved as "buy  \tmilk" (case and inner white space kept, ends trimmed). |
| R2.4 | PASS | evidence/r2-4.json | "Buy milk." returned `duplicateOf: null`. |
| R2.5 | PASS | evidence/r2-5.json | "Cafe" returned `duplicateOf: null` next to open "Café". |
| R2.6 | PASS | evidence/r2-6.json | "Buymilk" returned `duplicateOf: null`. |
| R2.7 | PASS | evidence/r2-7.json | "Cafe" + U+0301 was flagged against "Caf" + U+00E9 (code points recorded in the setup). |
| R3.1 | PASS | evidence/r3-1.json | Created exactly 720 h later (2026-12-31T10:00:00.000Z vs 2026-12-01T10:00:00.000Z): flagged. |
| R3.2 | PASS | evidence/r3-2.json | Created 720 h + 1 ms later: `duplicateOf: null`. |
| R3.3 | PASS | evidence/r3-3.json | Created 31 days later: `duplicateOf: null`. |
| R3.4 | PASS | evidence/r3-4.json | Created at the same millisecond: flagged. |
| R4.1 | PASS | evidence/r4-1.json | With open A then B, C's `duplicateOf` was A's ID. |
| R4.2 | PASS | evidence/r4-2.json | A aged exactly 720 h, B aged 10 days: C's `duplicateOf` was A's ID (35). |
| R4.3 | PASS | evidence/r4-3.json | A aged 720 h + 1 ms, B aged 10 days: C's `duplicateOf` was B's ID. |
| R4.4 | PASS | evidence/r4-4.json | A completed, B open: C's `duplicateOf` was B's ID. |
| R5.1 | PASS | evidence/r5-1.json | B pointed to A; after A was completed, the list showed B with `duplicateOf: null`. |
| R5.2 | PASS | evidence/r5-2.json | Completing the flagged B returned `duplicateOf: null`, and the list showed null too. |
| R5.3 | PASS | evidence/r5-3.json | B and C both pointed to A; after A was completed, both showed `duplicateOf: null` (C did not move to B). |
| R5.4 | PASS | evidence/r5-4.json | After the clock moved 31 days, the list still showed B with `duplicateOf` equal to A's ID. |
| R6.1 | PASS | evidence/r6-1.json | Flagged task carried the earlier task's ID both in the create response and in the list GET. |
| R6.2 | PASS | evidence/r6-2.json | Unflagged task had `duplicateOf` present and null on create, in the list, and on completion. |
| R6.3 | PASS | evidence/r6-3.json | Completing a flagged task whose earlier task is open returned `duplicateOf: null`. |
| R6.4 | PASS | evidence/r6-4.json | POST "Buy milk" with `duplicateOf` set to another task's ID returned 201 and `duplicateOf: null`, also in the list. |
| R7.1 | PASS | evidence/r7-1.json | After adding "buy milk" (no reload, page marker kept), its row showed "Possible duplicate of Buy milk" with "Buy milk" as a link to `#task-1` (screen: evidence/r7-1.png). |
| R7.2 | PASS | evidence/r7-2.json | After reload, the same row (task-19, "buy milk") still showed the banner and it was the only banner (screen: evidence/r7-2.png). |
| R7.3 | PASS | evidence/r7-3.json | Initial Home list of unflagged tasks: no row had a banner (screen: evidence/r7-3.png). |
| R7.4 | PASS | evidence/r7-4.json | Completing "Buy milk" on the page removed the banner from "buy milk" without a reload (screen: evidence/r7-4.png). |
| R7.5 | PASS | evidence/r7-5.json | Completing the flagged "filler 3" removed its banner "Possible duplicate of Filler 3" without a reload (screen: evidence/r7-5.png). |
| R7.6 | PASS | evidence/r7-6.json | Banner showed the text "<img src=x onerror=alert(1)>"; 0 img elements on the page, no alert and no dialog (screen: evidence/r7-6.png). |
| R8.1 | PASS | evidence/r8-1.json | With row task-1 out of view (900x500 viewport), both a mouse click and keyboard Enter on the link scrolled it into view and highlighted only it (orange outline, background changed to rgb(255, 251, 232); screens: evidence/r8-1-mouse.png, evidence/r8-1-keyboard.png). |
| R8.2 | PASS | evidence/r8-2.json | With task-1 highlighted, activating the "Filler 3" link left only the Filler 3 row highlighted (screen: evidence/r8-2.png). |
| R8.3 | PASS | evidence/r8-3.json | After a highlight, each of adding a task, completing a task, changing list (and back), and reloading left no highlighted row (screen: evidence/r8-3.png). |
| R9.1 | PASS | evidence/r9-1.json | Old database (no `duplicate_of` column) with two open "Buy milk": after the new version opened it, both lists and all four tasks returned with the same values, and both "Buy milk" had `duplicateOf: null`. |
| R9.2 | PASS | evidence/r9-2.json | Old database with one open "Buy milk" aged 5 days: new "Buy milk" returned 201 with `duplicateOf: 1`, the old task. |
| R9.3 | PASS | evidence/r9-3.json | On an old database, an old task was completed and a new task created; after a restart on the same file, the earlier changes were kept and old and new tasks were completed and another task created. |
