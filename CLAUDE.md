# Taskboard

A small task tracker, used to teach an AI software delivery flow. `docs/scenario/run-log.md` records its first run.

- `src/` the API (Fastify) and the store (SQLite). `public/` the web page, plain JavaScript.
- `npm run test:all` runs lint, types, unit, API and browser tests. `npm start` serves http://127.0.0.1:3000.
- Time is injected into `TaskStore`. Never call `Date.now()` or `new Date()` in a query or a rule.

## The flow

Work on one feature lives in `specs/<feature>/`. `spec/<feature>` brings `spec.md` to main first. Then one branch,
`feature/<ID>-<name>`, carries the feature from its plan to its merge, with one pull request that is a draft until
Ship. The stage is read from what exists and what is approved, not from the branch name. Control files change only
on `chore/<name>`.

| Stage | What it leaves in `specs/<feature>/` | It ends when |
|---|---|---|
| Plan | `plan.md`, `test-plan.md`, `critique.md` | the reviewing engineer approves the draft pull request |
| Build | tests, then code, one commit per task; `deviations.md` if any | the stop gate passes |
| Verify | `evidence/`, `verification.md` | every criterion has a PASS row and current evidence |
| Review | the findings, and what was decided for each | the fixes are back through Build |
| Ship | the pull request, ready for review | the reviewing engineer approves and a person merges |

The feature engineer does everything that is not an approval. The reviewing engineer, who is not the author, gives
both approvals. Never approve, dismiss or request a review yourself, and never merge.

## The files

- `spec.md`: requirements as `### R1: ...`, acceptance criteria as `- **R1.1** Given ..., when ..., then ...`.
- `plan.md`: every criterion ID mapped to files and tests, and the feature cut into tasks, `### T1: ...`, each naming
  the criteria it covers and the files it changes. A file or a test that no task names does not count.
- `test-plan.md`: the cases, by level. Written in Plan, and approved with the plan by one approving review.
- `critique.md`: the critic's report on the plan and the test plan, unedited.
- `deviations.md`: each changed file that no task of the plan named, with the reason. A new file that the plan did not
  name is not a deviation: it goes back to the plan and its approval.
- `evidence/`: one `.json` per criterion, each recording the `"commit"` it was taken on. `verification.md`: one PASS
  or FAIL row per criterion.

## The rules

- No test and no code before the plan and the test plan are approved on GitHub. A push of code does not cancel the
  approval; an edit to either file does, and so does GitHub giving no answer.
- One task is one commit, made when its tests pass. Its subject starts with the task: `T1 ...`. A later correction:
  `T1 fix ...`. A healer's repair of a locator: `Repair ...`.
- Test titles start with the criterion ID: `R1.2 does not flag ...`.
- If a test fails, the product is wrong until a person says otherwise. Never skip a test or loosen a check.
- Evidence is good for the code it was taken on. After a change to `src/` or `public/`, run the verifier again.
- When a hook blocks you, fix the cause. Do not look for another way to make the same change.
- Use the named subagents (`critic`, `test-writer`, `verifier`), never a fork, and do not tell them your reasoning.
