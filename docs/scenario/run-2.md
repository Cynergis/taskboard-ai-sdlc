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

## Stage 4: Review

| # | Who | Step | Expected | What happened |
|---|---|---|---|---|
| 4.1 | AUTOMATED | Three `feature-dev:code-reviewer` subagents in parallel, each told to read `REVIEW.md` and `CLAUDE.md` first: bugs and correctness; the strength of the tests; conventions, security and simplicity | Findings of high confidence only | Bugs: none. Tests: none. Conventions: one |
| 4.2 | AUTOMATED | Claude checks the finding against `REVIEW.md` and `git diff --name-status origin/main...HEAD` | The finding holds or not | It holds |
| 4.3 | HUMAN | Decides what to do with the finding | A decision | "Take it off the branch" |
| 4.4 | AUTOMATED | `git rm --cached docs/scenario/run-2.md`, commit, push. The file stays on the machine and reaches main later by its own `chore/` pull request | The branch changes only files the plan names, and the feature's own folder | Done. Coverage still passed at full depth, and the plan approval still held |

The finding: this file, `docs/scenario/run-2.md`, is new on the feature's branch, and the plan does not name it.
`REVIEW.md` asks for that to be reported, and `CLAUDE.md` says a new file the plan did not name goes back to the
plan and its approval. The coverage script did not see it, because it looks only at `src/`, `public/` and `tests/`.

The reviewers could not run commands, so they read the files as they are and not the difference from main.

## Stage 5: Ship

| # | Who | Step | Expected | What happened |
|---|---|---|---|---|
| 5.1 | AUTOMATED | Wait for the checks after the last push | `checks` and `sast` green | Green. "ask" red: "401 Invalid bearer token", the known invalid token on GitHub; not required |
| 5.2 | AUTOMATED | `gh pr edit 13 --body-file ...`, then `gh pr ready 13` | The pull request is ready for review, and the checks run at full depth | Ready. The CI run that followed had `PR_DRAFT: false` and its coverage step printed "Passed (full)" |
| 5.3 | HUMAN | The reviewing engineer reads the change, the verification and the review, and approves pull request 13 on GitHub, then says "merge" | An approval recorded on GitHub on the last commit | Approved on `5f8ac87`, the last commit |
| 5.4 | AUTOMATED | Read the approval and the checks, then `gh pr merge 13 --squash` | The feature on main, and main green | Merged as `2392d28`. CI on main: success |

After the merge the stop gate blocked the end of the turn: the checkout was still on the feature's branch, and
with pull request 13 merged its approvals no longer counted. The gate's message said to open a new pull request
or undo the changes. Neither was right. The fix was `git switch main` and a fast-forward to `origin/main`.

## What the run answered

| Question | Answer |
|---|---|
| Does a push of code cancel the plan approval? | No. GitHub dismisses the review and records the commit that caused it, and the flow reads that |
| Does an edit to the plan after its approval stop the code? | Yes |
| Does a file the plan did not name get asked for as a deviation? | Yes for product and test files, with two holes: see below |
| Do the conventions hold in practice? | `T1 ...` commits: yes. `deviations.md` and `Repair ...`: not needed in this run, so not exercised on a real case |

Not exercised by this run: a healer's repair, a real deviation, a `T1 fix` after Verify, a request for changes,
evidence made stale by a later change to the code.

## Faults found, and what was done

Fixed on `chore/run-2-fixes`, each with a control test that fails on the old scripts:

| Fault | Fix |
|---|---|
| The stop gate's browser run and a run started by hand deleted each other's files | The gate's run gets its own results folder (`E2E_OUT`), as it already had its own port. Two full runs at the same time: 28 passed in each |
| A file that the plan mentions only to say it does not change passed as planned | A file is named only when a task of the plan names it |
| A new file outside `src/`, `public/` and `tests/` was not checked against the plan | Every changed file is checked, except the feature's own folder under `specs/` |
| After a merge, the gate said to open a new pull request or undo the work | It says the branch is finished, and to switch to main |
| One test file held cases of two tasks, so one case went in with the wrong task's commit | The critic now looks for a file that two tasks name. No script enforces it |

Left open:

- The "ask" check on GitHub cannot answer until a person replaces the model's token there.
- The critic did not read the test plan again after its finding was corrected.
- The reviewers could not run commands, so they read the files and not the difference from main.
- The cost of the run was not totalled: the subagents ran inside one session. The gate questions cost about $0.02 each.
