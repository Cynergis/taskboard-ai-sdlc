# Spec: reopen a completed task

A task that was completed by mistake cannot be brought back today: the only way is to create it
again, which loses its creation time. This feature lets a person reopen a completed task, through
the API and on the page.

This file stands in for the feature gate of Spec Room: it reaches main by a pull request of its
own, before the feature's branch is opened.

## Definitions

- **Completed task:** a task whose `completedAt` holds a time.
- **Open task:** a task whose `completedAt` is `null`.
- **Reopen:** to make a completed task open again. Nothing else about the task changes: its ID,
  list, title, owner, due date and `createdAt` stay as they were.
- **Flagged task, earlier task, `duplicateOf`, banner:** as defined in
  `specs/duplicate-detection/spec.md`. A flagged task and its earlier task were fixed when the
  flagged task was created.

## Requirements

### R1: A completed task can be reopened through the API

- **R1.1** Given a completed task, when a client sends `POST /api/tasks/<id>/reopen`, then the
  response has status 200 and returns the task with `completedAt` `null`.
- **R1.2** Given a completed task that was reopened, when the client lists the tasks of its list,
  then the task is in the list with `completedAt` `null`, and its `id`, `listId`, `title`,
  `owner`, `dueDate` and `createdAt` are the same as before it was completed.
- **R1.3** Given a task that was reopened, when it is completed again, then its `completedAt` is
  the time of this second completion, not of the first.
- **R1.4** Given a completed task in a list with other tasks, when it is reopened, then the order
  of the tasks returned for the list does not change, and no other task changes.

### R2: Reopening is safe to repeat and refuses what does not exist

- **R2.1** Given an open task, when a client sends `POST /api/tasks/<id>/reopen`, then the
  response has status 200, returns the task unchanged, and the task is still open.
- **R2.2** Given no task with ID 999999, when a client sends `POST /api/tasks/999999/reopen`,
  then the response has status 404 and the body `{ "error": "Task not found" }`.
- **R2.3** Given an ID that is not a whole number, such as `abc`, when a client sends
  `POST /api/tasks/abc/reopen`, then the response has status 400 and no task changes.

### R3: The duplicate flag follows the rule that already exists

The flag lasts only while the flagged task and its earlier task are both open. Reopening can
make that true again. Reopening never creates a flag.

- **R3.1** Given a flagged task that was completed and its earlier task that is open, when the
  flagged task is reopened, then the returned task's `duplicateOf` is the earlier task's ID.
- **R3.2** Given a flagged task that is open and its earlier task that was completed, when the
  earlier task is reopened, then the flagged task's `duplicateOf` is the earlier task's ID
  again.
- **R3.3** Given a flagged task and its earlier task, both completed, when only the flagged task
  is reopened, then its `duplicateOf` is `null`.
- **R3.4** Given a completed task "Buy milk" that was not flagged when it was created, and an
  open task "Buy milk" created later in the same list and not flagged either, when the completed
  task is reopened, then the `duplicateOf` of both tasks is `null`.

### R4: The page lets a person reopen a completed task

- **R4.1** Given a completed task on the page, then its row shows the status "Done" and a button
  "Reopen" whose accessible name is "Reopen" followed by the task's title.
- **R4.2** Given a completed task on the page, when the person activates its "Reopen" button,
  then, without a page reload, the row no longer shows "Done", it shows the "Complete" button,
  and no error is shown.
- **R4.3** Given an open task on the page, then its row has no "Reopen" button.
- **R4.4** Given a flagged task that was completed, with its earlier task open, when the person
  reopens the flagged task on the page, then its row shows the banner "Possible duplicate of"
  with a link to the earlier task, without a page reload.
- **R4.5** Given a completed task whose title is `<img src=x onerror=alert(1)>`, then the page
  shows that title as text in the "Reopen" button's accessible name and runs no script.

## Out of scope

- Recording who reopened a task, when, or how many times.
- Asking for confirmation before reopening.
- Looking for a new match when a task is reopened (R3.4).
- Deleting a task, or editing its title, owner or due date.
