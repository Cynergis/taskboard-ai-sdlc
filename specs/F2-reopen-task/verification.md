# Verification: reopen a completed task

Checked on commit `3324dcf15873e5167c0c4ec40a57ecb5486ed7d4`, against the running app with fresh seed data.

| ID | Result | Evidence | What was seen |
|---|---|---|---|
| R1.1 | PASS | evidence/r1-1.json | Reopening the seeded completed task "Water the plants" returned 200 and the task with `completedAt` null. |
| R1.2 | PASS | evidence/r1-2.json | After complete and reopen, the task was in its list with `completedAt` null; `id`, `listId`, `title`, `owner`, `dueDate` and `createdAt` were the same as before completion. |
| R1.3 | PASS | evidence/r1-3.json | The second completion, about 1.2 seconds after the first, gave a new `completedAt` that fell within the time of the second request. |
| R1.4 | PASS | evidence/r1-4.json | Reopening a task between an open and a completed one kept the order of IDs; every other task in both lists was unchanged. |
| R2.1 | PASS | evidence/r2-1.json | Reopening an open task returned 200 and the task unchanged, twice in a row; it was still open in the list. |
| R2.2 | PASS | evidence/r2-2.json | ID 999999 returned 404 and exactly `{ "error": "Task not found" }`. |
| R2.3 | PASS | evidence/r2-3.json | `abc`, `1.5` and a completed task's ID followed by `abc` each returned 400; all tasks were the same before and after. |
| R3.1 | PASS | evidence/r3-1.json | The flagged task had `duplicateOf` null while completed; the reopen response had the earlier task's ID again. |
| R3.2 | PASS | evidence/r3-2.json | The flagged task lost its `duplicateOf` when the earlier task was completed, and had it again after the earlier task was reopened. |
| R3.3 | PASS | evidence/r3-3.json | With both completed, reopening only the flagged task gave `duplicateOf` null in the response and in the list; the earlier task stayed completed. |
| R3.4 | PASS | evidence/r3-4.json | After reopening the older "Buy milk", both "Buy milk" tasks were open and both had `duplicateOf` null. |
| R4.1 | PASS | evidence/r4-1.json, evidence/r4-1.png | The completed row showed "Done" and one button "Reopen" with the accessible name "Reopen Fix the tap". |
| R4.2 | PASS | evidence/r4-2.json, evidence/r4-2.png | After the click the row had no "Done" and showed "Complete"; no error was visible and the page did not reload. |
| R4.3 | PASS | evidence/r4-3.json, evidence/r4-3.png | No open task's row in the list had a "Reopen" button; each had "Complete". |
| R4.4 | PASS | evidence/r4-4.json, evidence/r4-4.png | No banner while completed; after the click the row showed "Possible duplicate of" with a link to the earlier task, without a reload. |
| R4.5 | PASS | evidence/r4-5.json, evidence/r4-5.png | The button's accessible name held the title as text; no image element, no request for `x`, no dialog and no page error, before and after reopening. |
