# Spec: duplicate task detection

People add the same task twice without noticing. When a new task matches an open task that is
already in the list, Taskboard still saves it, marks it as a possible duplicate and links to the
earlier one. It warns and never blocks. Source: `prd.md`.

## Definitions

- **Open task:** a task that has not been completed.
- **Same title:** two titles are the same when they are equal after all of these:
  - white space at the start and end is removed;
  - each run of white space (spaces, tabs, line breaks) inside the title counts as one space;
  - upper and lower case are treated as equal, including for accented letters;
  - the two ways of encoding an accented letter (one character, or a letter followed by a
    combining mark) are treated as equal.

  Everything else counts, including punctuation and accents. The title is saved and shown as it
  is today: matching changes nothing about it.
- **Age:** the time elapsed between the creation of an existing task and the creation of the new
  one. It is not a count of calendar days, so time zones and clock changes play no part.
- **Window:** an age of at most 30 days, where 30 days is exactly 720 hours. Times are compared
  to the millisecond.
- **Match:** an existing task that, at the moment the new task is created, is open, is in the
  same list, has the same title and is inside the window. A task that is itself flagged can be a
  match. Owner and due date play no part.
- **Flagged task:** a task that had at least one match when it was created. Its **earlier task**
  is the oldest of those matches, meaning the one created first. Both are fixed at creation.
- **`duplicateOf`:** the field through which an API client sees the flag. It holds the ID of the
  earlier task while the flagged task and the earlier task are both open, and `null` otherwise.
- **Banner:** the warning the page shows on a flagged task.

## Requirements

### R1: A new task with a match is saved and flagged

- **R1.1** Given an open task "Buy milk" in a list, when a task "Buy milk" is created in that
  list, then the request succeeds with status 201, both tasks are in the list, and the new task's
  `duplicateOf` is the ID of the first one.
- **R1.2** Given a list with no task titled "Buy milk", when a task "Buy milk" is created, then
  its `duplicateOf` is `null`.
- **R1.3** Given an open task "Buy milk" in the list "Home", when a task "Buy milk" is created in
  the list "Work", then its `duplicateOf` is `null`.
- **R1.4** Given a completed task "Buy milk" and no open one in the list, when a task "Buy milk"
  is created, then its `duplicateOf` is `null`.
- **R1.5** Given an open task "Send the report" with owner Ana and due date 2027-01-15, when a
  task "Send the report" with owner Sam and due date 2027-02-01 is created in the same list, then
  the new task is flagged.
- **R1.6** Given an open match, when a task is created through the page, then the task is added
  without any confirmation step or error.

### R2: Titles are compared as defined under "Same title"

- **R2.1** Given an open task "Buy milk", when a task "BUY Milk" is created in the same list,
  then it is flagged.
- **R2.2** Given an open task "Été à Paris", when a task "ÉTÉ À PARIS" is created in the same
  list, then it is flagged.
- **R2.3** Given an open task "Buy milk", when a task titled "  buy", two spaces, a tab,
  "milk  " is created in the same list, then it is flagged, and its saved title keeps its own
  case and inner white space, with the white space at both ends removed.
- **R2.4** Given an open task "Buy milk", when a task "Buy milk." is created in the same list,
  then it is not flagged.
- **R2.5** Given an open task "Café", when a task "Cafe" is created in the same list, then it is
  not flagged.
- **R2.6** Given an open task "Buy milk", when a task "Buymilk" is created in the same list, then
  it is not flagged.
- **R2.7** Given an open task "Café" whose "é" is one character, when a task "Café" typed as "e"
  followed by a combining accent is created in the same list, then it is flagged.

### R3: Only tasks inside the 30-day window are matches

- **R3.1** Given an open task "Buy milk", when a task "Buy milk" is created in the same list
  exactly 30 days (720 hours) later, then the new task is flagged.
- **R3.2** Given an open task "Buy milk", when a task "Buy milk" is created in the same list 30
  days and 1 millisecond later, then the new task is not flagged.
- **R3.3** Given an open task "Buy milk", when a task "Buy milk" is created in the same list 31
  days later, then the new task is not flagged.
- **R3.4** Given an open task "Buy milk", when a task "Buy milk" is created in the same list at
  the same millisecond, then the new task is flagged.

### R4: The link points to the oldest match

- **R4.1** Given open tasks "Buy milk" A and, created after it, B in the same list, both inside
  the window, when a third task "Buy milk" C is created, then C's `duplicateOf` is A's ID.
- **R4.2** Given open tasks "Buy milk" A, aged exactly 30 days, and B, aged 10 days, when C is
  created, then C's `duplicateOf` is A's ID.
- **R4.3** Given open tasks "Buy milk" A, aged 30 days and 1 millisecond, and B, aged 10 days,
  when C is created, then C's `duplicateOf` is B's ID.
- **R4.4** Given a completed task "Buy milk" A and a newer open one B, both inside the window,
  when C is created, then C's `duplicateOf` is B's ID.

### R5: The flag lasts only while both tasks are open

- **R5.1** Given a flagged task, when the earlier task is completed, then the flagged task's
  `duplicateOf` is `null`.
- **R5.2** Given a flagged task, when the flagged task is completed, then its `duplicateOf` is
  `null`.
- **R5.3** Given open tasks "Buy milk" A, B and C where B and C both have A as earlier task, when
  A is completed, then the `duplicateOf` of B and of C is `null`, and C does not move to B.
- **R5.4** Given a flagged task and its earlier task, both open, when more than 30 days pass,
  then the flagged task's `duplicateOf` still holds the earlier task's ID.

### R6: API clients see the flag wherever a task is returned

- **R6.1** Given a flagged task, when the client creates it, or lists the tasks of its list, then
  the returned task carries `duplicateOf` with the earlier task's ID.
- **R6.2** Given any task that is not flagged, when the API returns it on creation, in a task
  list or on completion, then `duplicateOf` is present and `null`.
- **R6.3** Given a flagged task whose earlier task is open, when the client completes the flagged
  task, then the returned task has `duplicateOf` `null`.
- **R6.4** Given a list with no match for "Buy milk", when a client creates a task "Buy milk" and
  sends a `duplicateOf` value in the request, then the value is ignored and `duplicateOf` is
  `null`.

### R7: The page shows a banner on a flagged task

- **R7.1** Given an open task "Buy milk", when a person adds "buy milk" on the page, then,
  without reloading, the new task's row shows the banner "Possible duplicate of Buy milk", where
  "Buy milk" is a link and is written as the earlier task's title is.
- **R7.2** Given a banner on the page, when the page is reloaded, then the banner is still on the
  same row.
- **R7.3** Given a task that is not flagged, when the page shows it, then its row has no banner.
- **R7.4** Given a banner on the page, when the person completes the earlier task, then the
  banner disappears without a reload.
- **R7.5** Given a banner on the page, when the person completes the flagged task, then the
  banner disappears without a reload.
- **R7.6** Given an earlier task whose title is `<img src=x onerror=alert(1)>`, when the banner
  on its duplicate is shown, then the title appears as that text, no image is created and no
  script runs.

### R8: The banner link takes the person to the earlier task

- **R8.1** Given a banner whose earlier task is outside the visible part of the page, when the
  person activates the link by mouse or keyboard, then the earlier task's row is scrolled into
  view and visibly highlighted.
- **R8.2** Given a highlighted row, when the person activates a banner link to a different task,
  then only that task's row is highlighted.
- **R8.3** Given a highlighted row, when the person adds a task, completes a task, changes list
  or reloads the page, then no row is highlighted.

### R9: Existing data keeps working

- **R9.1** Given a database created before this feature that holds two open tasks "Buy milk" in
  one list, when the new version opens it, then every list and task is still there with its
  values unchanged, and `duplicateOf` is `null` on both.
- **R9.2** Given a database created before this feature that holds one open task "Buy milk"
  inside the window, when a task "Buy milk" is created in that list, then it is flagged with the
  old task as its earlier task.
- **R9.3** Given a database created before this feature, when the new version has opened it, then
  its open tasks can be completed and new tasks can be created, also after a restart.

## Out of scope

- Blocking a duplicate, or asking for confirmation before saving it.
- Flagging tasks that existed before this feature.
- Dismissing a banner ("this is not a duplicate").
- Moving a flag to another match when the earlier task is completed.
- Similar but not identical titles, such as typos, punctuation or missing accents.
- Matching across lists, or using owner or due date.
- Merging or deleting duplicates.
- Changing the 30 days, or turning detection off.
