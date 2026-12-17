# Taskboard duplicate detection: browser scenarios (R1.6, R7, R8)

## Application Overview

Browser scenarios for the duplicate-detection banner. Page facts learned from the running app (seed state): a combobox labelled "List" (id `list`, options Home=1, Work=2, Home selected); add-task form with textboxes labelled "Title", "Owner", "Due date" and a button "Add task"; the task list is `ul#tasks` (aria-label "Tasks") whose rows are `li#task-<id>` with children `span.title`, `span.details` ("Owner: Ana" or empty) and a button with aria-label "Complete <title>" (text "Complete"). A completed row gets class `done` and shows `span.status` "Done" instead of the button. Seed data in Home: "Buy milk" (open, Ana, task-1), "Clean the gutters" (open, Sam, task-2), "Water the plants" (done, task-4). Work list contents not inspected. The banner and its link do not exist yet: their selectors below are ASSUMPTIONS from the spec (banner = text "Possible duplicate of <title>" inside the flagged row, link = role link with the earlier title as its name; highlight = a visible class/style on the earlier row, exact hook to be fixed in the plan). Tests should locate them by role/text, not by invented test ids, and be adjusted once the real markup exists. Every scenario assumes a fresh seeded app (page.goto("/"), list Home selected) and is independent. Time is not controlled in the browser; all scenarios create tasks in the same test run so they fall inside the 30 day window. Per project rules, test titles start with the criterion ID.

## Test Scenarios

### 1. R1.6 Page adds a duplicate without confirmation

**Seed:** `tests/browser/seed.spec.ts`

#### 1.1. R1.6 adds a task that has an open match without confirmation or error

**File:** `tests/browser/duplicate-detection/add-without-confirmation.spec.ts`

**Steps:**
  1. Start state: seed, Home list, open task "Buy milk" (task-1). Register a dialog handler that records any alert/confirm/prompt and fail-on-dialog, and collect console errors and page errors.
    - expect: No dialog is registered yet.
  2. Fill Title with "Buy milk" and click "Add task" exactly once. Do not click anything else.
    - expect: A new row with title "Buy milk" appears in ul#tasks, so two rows titled "Buy milk" exist.
    - expect: No dialog (confirm/alert/prompt) appeared, no confirmation element or modal is visible, and no error message is shown on the page.
    - expect: The Title field is cleared or left as the app does today for a non-duplicate add (same behaviour as adding "Clean the windows"), and the Add task button is still enabled.
    - expect: No page error and no failed network request (the create request returned 201).
  3. Reload the page.
    - expect: Both "Buy milk" rows are still listed, so the task was saved.

#### 1.2. R1.6 negative: a unique title and a duplicate title behave the same way for the person

**File:** `tests/browser/duplicate-detection/add-without-confirmation.spec.ts`

**Steps:**
  1. Start state: seed. Add "Brand new task" and note the number of clicks and dialogs needed. Then add "Brand new task" again.
    - expect: Both adds needed one click on Add task and zero dialogs. The second add is not blocked, and three rows total beyond seed (two "Brand new task") are shown.

### 2. R7 Banner on a flagged task

**Seed:** `tests/browser/seed.spec.ts`

#### 2.1. R7.1 shows the banner with a link to the earlier task right after adding, without reload

**File:** `tests/browser/duplicate-detection/banner.spec.ts`

**Steps:**
  1. Start state: seed, Home list, open "Buy milk" (Ana). Record a navigation counter (for example a window marker set via evaluate) to prove no reload happens.
    - expect: The marker is set.
  2. Fill Title with "buy milk" (lower case) and click "Add task".
    - expect: A new row titled "buy milk" (saved as typed) appears.
    - expect: That new row contains the text "Possible duplicate of Buy milk".
    - expect: Inside the banner, "Buy milk" is a link (role link, name "Buy milk"), written with the earlier task's title casing "Buy milk", not the new title's "buy milk".
    - expect: The window marker is still present, so the page was not reloaded.
    - expect: The original "Buy milk" row (task-1) has no banner.

#### 2.2. R7.1 same-title match with different case, spacing and accents composition shows the earlier task's own title in the link

**File:** `tests/browser/duplicate-detection/banner.spec.ts`

**Steps:**
  1. Start state: seed. Add "  Été   à Paris  " in Home (first task, no banner expected), then add "ÉTÉ À PARIS".
    - expect: The second row shows "Possible duplicate of" followed by a link whose text is the earlier task's title as displayed in its own row ("Été à Paris" as stored, with inner white space as shown today).

#### 2.3. R7.1 the banner is only on the new row and not on a different-list task with the same title

**File:** `tests/browser/duplicate-detection/banner.spec.ts`

**Steps:**
  1. Start state: seed. Select the Work list and add "Buy milk".
    - expect: The new Work row has no banner, because the open "Buy milk" is in Home (different list).
  2. Switch to Home.
    - expect: The seeded "Buy milk" row has no banner.

#### 2.4. R7.2 banner is still on the same row after reload

**File:** `tests/browser/duplicate-detection/banner.spec.ts`

**Steps:**
  1. Start state: seed. Add "Buy milk" so the second "Buy milk" row is flagged. Note its row id (li#task-N) and its position.
    - expect: Banner "Possible duplicate of Buy milk" is on the new row.
  2. Reload the page (Home is selected after reload; if the app does not keep the list, reselect Home).
    - expect: Exactly one banner is on the page.
    - expect: It is on the same row id (li#task-N) as before, and its link still reads "Buy milk".
    - expect: The earlier row (task-1) still has no banner.

#### 2.5. R7.3 rows that are not flagged have no banner

**File:** `tests/browser/duplicate-detection/banner.spec.ts`

**Steps:**
  1. Start state: seed, no additions. Inspect every row in Home (open and done) and then switch to Work.
    - expect: No row in either list contains the text "Possible duplicate" or a banner link.
  2. Add "Buy milk." (trailing full stop), then "Buymilk", then "Café" and then "Cafe" in Home.
    - expect: None of the four new rows has a banner (punctuation, missing space and accent differences are not duplicates).

#### 2.6. R7.3 a completed matching task does not flag the new task

**File:** `tests/browser/duplicate-detection/banner.spec.ts`

**Steps:**
  1. Start state: seed. Complete "Buy milk" with its "Complete Buy milk" button, then add "Buy milk".
    - expect: The new row has no banner, because the only match is completed.

#### 2.7. R7.4 banner disappears without reload when the earlier task is completed

**File:** `tests/browser/duplicate-detection/banner.spec.ts`

**Steps:**
  1. Start state: seed. Add "Buy milk" so the new row (N) is flagged. Set a no-reload marker.
    - expect: Banner shown on row N.
  2. Click the "Complete Buy milk" button of the original row (task-1; use the row's button, not the new row's).
    - expect: Task-1 shows "Done".
    - expect: The banner on row N is gone, without a reload (marker still present).
    - expect: Row N is still open with its Complete button.

#### 2.8. R7.4 completing the earlier task clears every banner that pointed at it

**File:** `tests/browser/duplicate-detection/banner.spec.ts`

**Steps:**
  1. Start state: seed. Add "Buy milk" twice (rows B and C, both flagged with the seeded task as earlier task).
    - expect: Both B and C show the banner.
  2. Complete the seeded "Buy milk" (task-1).
    - expect: Both banners disappear without a reload, and C does not get a banner pointing at B.

#### 2.9. R7.5 banner disappears without reload when the flagged task is completed

**File:** `tests/browser/duplicate-detection/banner.spec.ts`

**Steps:**
  1. Start state: seed. Add "Buy milk" so row N is flagged. Set a no-reload marker.
    - expect: Banner shown on row N.
  2. Click the Complete button inside row N (li#task-N).
    - expect: Row N shows Done and has class done.
    - expect: The banner is gone from row N without a reload.
    - expect: The seeded task-1 row is unchanged and still open.

#### 2.10. R7.6 an HTML-looking earlier title is shown as text and runs nothing

**File:** `tests/browser/duplicate-detection/banner.spec.ts`

**Steps:**
  1. Start state: seed. Register a dialog handler that records dialogs. Add the title `<img src=x onerror=alert(1)>` in Home, then add the same title again.
    - expect: Both rows show the literal text `<img src=x onerror=alert(1)>` in their titles.
  2. Inspect the banner of the second row.
    - expect: The banner text is "Possible duplicate of <img src=x onerror=alert(1)>" and the link's text content equals the literal title.
    - expect: The page contains no img element created from the title (ul#tasks img count is 0, and document.querySelectorAll('img[src="x"]') is empty).
    - expect: No dialog (alert) was raised, including after waiting about 1 second and after reload.

### 3. R8 Banner link navigates to the earlier task

**Seed:** `tests/browser/seed.spec.ts`

#### 3.1. R8.1 activating the link by mouse scrolls the off-screen earlier task into view and highlights it

**File:** `tests/browser/duplicate-detection/banner-link.spec.ts`

**Steps:**
  1. Start state: seed, Home. Add "Target task" first, then add at least 30 filler tasks with unique titles ("Filler 1" .. "Filler 30") so that the list is taller than the viewport (use a small viewport such as 1280x500 if needed). Then add "Target task" again. Scroll to the new row at the bottom.
    - expect: The second "Target task" row shows the banner "Possible duplicate of Target task".
    - expect: The first "Target task" row is outside the viewport (its bounding box is not within the visible area).
  2. Click the link in the banner with the mouse.
    - expect: The first "Target task" row is now inside the viewport (fully visible, or at least its title).
    - expect: The first row is visibly highlighted: it has a highlight style that differs from the other rows (for example a different background colour, checked by comparing computed style or the agreed highlight class).
    - expect: The second "Target task" row and the fillers are not highlighted.
    - expect: The page did not reload and the URL does not lead to a broken page.

#### 3.2. R8.1 activating the link by keyboard does the same

**File:** `tests/browser/duplicate-detection/banner-link.spec.ts`

**Steps:**
  1. Start state: same as the previous scenario (earlier row off screen).
    - expect: The earlier row is out of view.
  2. Move focus to the banner link with Tab (or link.focus()) and press Enter.
    - expect: The link is focusable and shows a focus indicator.
    - expect: The earlier row is scrolled into view and highlighted as in the mouse scenario.
  3. Scroll back down, focus the link again and press Enter a second time. (Space is not required for a link.)
    - expect: The earlier row is again in view and highlighted (activating twice does not remove or break the highlight).

#### 3.3. R8.2 activating a link to a different task moves the highlight

**File:** `tests/browser/duplicate-detection/banner-link.spec.ts`

**Steps:**
  1. Start state: seed. Add "Alpha", "Beta", then "Alpha" again (flagged, links to first Alpha) and "Beta" again (flagged, links to first Beta).
    - expect: Two banners, one on each of the second rows.
  2. Click the banner link in the second Alpha row.
    - expect: Only the first Alpha row is highlighted (count of highlighted rows is 1).
  3. Click the banner link in the second Beta row.
    - expect: Only the first Beta row is highlighted.
    - expect: The first Alpha row is no longer highlighted. Exactly one row is highlighted in total.

#### 3.4. R8.3 adding a task clears the highlight

**File:** `tests/browser/duplicate-detection/banner-link.spec.ts`

**Steps:**
  1. Start state: seed. Add "Buy milk" (flagged). Click its banner link so the seeded task-1 is highlighted.
    - expect: One highlighted row (task-1).
  2. Add a task "Something else".
    - expect: No row is highlighted.

#### 3.5. R8.3 completing a task clears the highlight

**File:** `tests/browser/duplicate-detection/banner-link.spec.ts`

**Steps:**
  1. Start state: seed. Add "Buy milk" and click the banner link so task-1 is highlighted. Then complete "Clean the gutters" (a task unrelated to the highlight).
    - expect: No row is highlighted after the completion.
  2. Repeat from fresh: highlight task-1, then complete the highlighted task-1 itself.
    - expect: No row is highlighted.

#### 3.6. R8.3 changing list clears the highlight

**File:** `tests/browser/duplicate-detection/banner-link.spec.ts`

**Steps:**
  1. Start state: seed. Add "Buy milk", click the banner link so task-1 is highlighted. Select Work in the List combobox, then select Home again.
    - expect: No row is highlighted in Work or in Home after switching back (the seeded Buy milk row is not highlighted).

#### 3.7. R8.3 reloading the page clears the highlight

**File:** `tests/browser/duplicate-detection/banner-link.spec.ts`

**Steps:**
  1. Start state: seed. Add "Buy milk", click the banner link so task-1 is highlighted. Reload the page.
    - expect: No row is highlighted.
    - expect: The banner is still on the flagged row (R7.2) but the earlier row is not highlighted.
    - expect: The URL carries no fragment or query that re-highlights a row on reload (if the link changes the URL hash, the highlight must still be absent after reload).

#### 3.8. R8.1 edge: link to an earlier task that is already visible still highlights it

**File:** `tests/browser/duplicate-detection/banner-link.spec.ts`

**Steps:**
  1. Start state: seed with a large viewport so both rows are visible. Add "Buy milk" and click the banner link.
    - expect: The seeded row is highlighted and the page does not scroll away from the visible area in a broken way (row remains visible).
