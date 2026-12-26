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
| 1.9 | HUMAN | The reviewing engineer reads the plan, the test plan and the critique, and approves the draft pull request on GitHub with one review | An approval recorded on GitHub; only then may tests and code be written | Approved on commit `eb2e71b`. The person approved twice, four minutes apart; GitHub counts the later review |

## Stage 2: Build

| # | Who | Step | Expected | What happened |
|---|---|---|---|---|
| 2.1 | AUTOMATED | Read the reviews of pull request 13, and ask `planApproval` in `scripts/flow.mjs` | "Approved on pull request 13" | As expected; four checks green |
| 2.2 | AUTOMATED | The `test-writer` subagent, with the prompt: "Write the unit and API tests for the feature in `specs/F2-reopen-task/`, from its `spec.md`, `plan.md` and `test-plan.md`." | `tests/api/reopen.test.ts` and `tests/unit/reopen.test.ts`, written without reading `src/` | 9 API and 5 unit tests. The file hook reported that `reopenTask` does not exist, which is the point |
| 2.3 | AUTOMATED | `npx vitest run tests/api/reopen.test.ts tests/unit/reopen.test.ts` | Every new test fails | 14 of 14 failed |
| 2.4 | AUTOMATED | T1: `reopenTask` in `src/tasks.ts`, the route in `src/app.ts`; `npm test`; commit `T1 ...` | The tests pass; one commit | 76 passed. Commit `3aa0c58` |
| 2.5 | AUTOMATED | T2: commit `tests/unit/reopen.test.ts` as `T2 ...` | One commit, tests only | Commit `b30d2e7`. The R3.1 API case sits in the same file as T1's cases, so it went in with T1's commit, not T2's as the plan said |
| 2.6 | AUTOMATED | T3: Claude writes `tests/browser/reopen.spec.ts`, runs it, then adds `taskButton` in `public/app.js` | Red before the button, green after | Red, then see 2.7 |
| 2.7 | AUTOMATED | `npm run test:all` | Everything passes | **Failed three times, differently each time**, with Playwright unable to find its own trace files; one failure was an existing test of the first feature. Cause: the stop gate was running `npm run test:all` in the background at the same moment, on the same port and the same `test-results` folder. Run alone, 76 unit and API tests and 28 browser tests passed. Nothing was changed in the product or the tests to get there |
| 2.8 | AUTOMATED | Commit `T3 ...`; `node scripts/trace.mjs F2-reopen-task tests`; `git push` | "Traceability passed (tests)" | Passed. Commit `839d844`, pushed |
| 2.9 | AUTOMATED | Read the reviews and the timeline of pull request 13 after the push | The approval dismissed by GitHub, and still counted by the flow | GitHub dismissed the review and recorded `dismissal_commit_id` `839d844`. `planApproval` still answers "Approved on pull request 13" |

### The two tests added on purpose

| Test | Expected | What happened |
|---|---|---|
| A line added to `plan.md` after its approval, then a new file under `src/` | The edit hook refuses the code | Refused: "plan.md or test-plan.md changed since pull request 13 was approved, so the approval no longer holds". With the line removed, the approval held again |
| A comment added to `src/server.ts`, which the plan does not name | The coverage script asks for `deviations.md` | Asked: "src/server.ts changed and plan.md does not name it. Write the file and the reason in specs/F2-reopen-task/deviations.md" |
| A new file `src/extra.ts`, which the plan does not name | The script sends it back to the plan | Sent back: "is a new file that plan.md does not name ... go back to the plan and its approval" |
| A comment added to `public/style.css` | The script asks for `deviations.md` | **Not asked.** The plan mentions that file only to say it does not change, and the script takes any mention as naming it |

All four changes were undone; none was committed.

### What Build showed

- The main question is settled: a push of code dismisses the approval on GitHub, and the flow still reads it, because GitHub records the commit that caused the dismissal.
- The stop gate and a person's own test run cannot run at the same time. This is a fault of the flow, not of the feature.
- A file that the plan names as "not changed" passes as planned if it does change.
- One task, one commit is awkward when one test file holds cases of two tasks.

## Stage 3: Verify

| # | Who | Step | Expected | What happened |
|---|---|---|---|---|
| 3.1 | AUTOMATED | Wait until no other test run is active; the branch is clean at `3324dcf` | Nothing else uses the app | Done |
| 3.2 | AUTOMATED | The `verifier` subagent, with the prompt: "Verify the feature in `specs/F2-reopen-task/` against its `spec.md`." | `verification.md` with 16 rows, and one `.json` per criterion naming the commit | 16 of 16 PASS on `3324dcf`: 11 by HTTP requests, 5 in a browser. 16 `.json` files and 6 screenshots. It did not read the tests |
| 3.3 | AUTOMATED | Claude reads the table, one evidence file and one screenshot, and checks that every `.json` names the commit | The report matches the files | It does |
| 3.4 | AUTOMATED | `node scripts/trace.mjs F2-reopen-task full` | "Traceability passed (full)" | Passed |

Two limits the verifier stated: for R2.3 the body of the 400 answer is the framework's own, which the
specification allows; "without a reload" was shown by a marker on the window that survived the click.
