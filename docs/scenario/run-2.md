# Run 2: feature F2, "reopen a completed task", through the one-branch flow

The second run of the flow, and the first since the repository changed on 25 December 2026: one branch per
feature, the plan and the test plan approved together by a review on GitHub, and checks on tasks, deviations,
repairs and evidence. `run-log.md` records the first run, under the old flow.

Each step says who acts (HUMAN or AUTOMATED), the command or prompt, what was expected, and what happened.
A step that did not work is written down as it happened.

## What this run must settle

| Question | Where it is answered |
|---|---|
| Does a push of code cancel the plan approval? The ruleset dismisses approvals at each push. | Build, first push |
| Does an edit to the plan after its approval stop the code? | Build, test added on purpose |
| Does a file the plan did not name get asked for as a deviation? | Build, test added on purpose |
| Do the conventions hold in practice: `T1 ...` commits, `deviations.md`, `Repair ...`? | Build and Verify |

## Stage 0: Specification (stands in for the feature gate of Spec Room)

| # | Who | Step | Expected | What happened |
|---|---|---|---|---|
| 0.1 | AUTOMATED | `git switch -c spec/F2-reopen-task origin/main` | A branch whose kind is `spec` | Done |
| 0.2 | AUTOMATED | Claude writes `specs/F2-reopen-task/spec.md`: 4 requirements, 16 criteria | The edit hook allows a file under `specs/` on a `spec/` branch | Allowed |
| 0.3 | AUTOMATED | `node scripts/trace.mjs F2-reopen-task spec` | "Traceability passed (spec)" | Passed |
| 0.4 | AUTOMATED | `node scripts/gate-question.mjs spec_testable F2-reopen-task` | `pass`, with a reason | `pass`, cost $0.02. It remarked that R3.1 and R3.2 left the other task's state implied. Both were made explicit before the pull request was opened |
| 0.5 | AUTOMATED | Commit, push, `gh pr create` | Pull request 12 on the public repository | Opened |
| 0.6 | HUMAN | The reviewing engineer reads the specification and approves pull request 12 on GitHub, then says "merge" | An approval recorded on GitHub | The person said "approved, merge it" twice while GitHub showed no review. Claude did not merge either time, and said why. The third time the approval was on GitHub |
| 0.7 | AUTOMATED | `gh pr merge 12 --squash`, after reading the approval and the required checks | The specification on main | Merged as `2a9bfa0` |

Decision put to the person in the specification: a reopened task gets its duplicate flag back when it and its
earlier task are both open again; reopening never creates a new flag.

Known before the run: the "ask" check on GitHub is red on a `spec/` pull request, because the model's token
stored there is no longer valid. It is not a required check.

What step 0.6 showed: a "yes" in the conversation does not open a gate. Only the review that GitHub records does.

## Stage 1: Plan

| # | Who | Step | Expected | What happened |
|---|---|---|---|---|
| 1.1 | AUTOMATED | `git switch -c feature/F2-reopen-task origin/main` | A branch whose kind is `feature`, with the merged specification | Done; `node scripts/trace.mjs F2-reopen-task spec` passed |
| 1.2 | AUTOMATED | Three `feature-dev:code-explorer` subagents in parallel: the most similar feature, the structure and its rules, the tests and the page | Three reports with files to read | Three reports. They agreed: no schema change, and the duplicate flag already behaves as R3 asks, because it is worked out on each read |
| 1.3 | AUTOMATED | Three `feature-dev:code-architect` subagents in parallel: the smallest change, the cleanest design, a pragmatic balance | Three designs to compare | Three designs, the same core, different in how much working code they touch |
| 1.4 | HUMAN | Chooses the design | One design | "Pragmatic design" |
| 1.5 | AUTOMATED | Claude writes `plan.md` (three tasks, six files named) and `test-plan.md` (9 API, 5 unit, 5 browser cases) | Both files | Written |
| 1.6 | AUTOMATED | `node scripts/trace.mjs F2-reopen-task plan` | "Traceability passed (plan)" | Passed |
| 1.7 | AUTOMATED | The `critic` subagent, with the prompt: "Review `specs/F2-reopen-task/plan.md` and `specs/F2-reopen-task/test-plan.md` against the approved `specs/F2-reopen-task/spec.md`." | A report, saved unedited as `critique.md` | Verdict "revise", one finding: cases B1 and B2 checked a button's accessible name but not its visible text. Both cases were corrected. The stop gate had refused to let the turn end while `critique.md` was missing |
| 1.8 | AUTOMATED | Commit, push, `gh pr create --draft` | One draft pull request for the feature | Draft pull request 13 |
| 1.9 | HUMAN | The reviewing engineer reads the plan, the test plan and the critique, and approves the draft pull request on GitHub with one review | An approval recorded on GitHub; only then may tests and code be written | *waiting* |
