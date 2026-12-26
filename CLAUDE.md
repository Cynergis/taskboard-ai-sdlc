# Taskboard

A small task tracker, used to teach the AI SDLC flow in `docs/playbook/`.

- `src/` the API (Fastify) and the store (SQLite). `public/` the web page, plain JavaScript.
- `npm run test:all` runs lint, types, unit, API and browser tests. `npm start` serves http://127.0.0.1:3000.
- Time is injected into `TaskStore`. Never call `Date.now()` or `new Date()` in a query or a rule.

## The flow

Work on one feature lives in `specs/<feature>/`. One branch carries it from its plan to its merge:
`feature/<ID>-<name>`, with one draft pull request. `spec/<feature>` brings `spec.md` to main first.
The stage is read from what exists and what is approved, not from the branch name.
Control files change only on `chore/<name>`.

- `spec.md`: requirements as `### R1: ...`, acceptance criteria as `- **R1.1** Given ..., when ..., then ...`.
- `plan.md`: every criterion ID mapped to files and tests. `test-plan.md`: the cases, by level. Both are written in Plan.
- `plan.md` cuts the feature into tasks, `### T1: ...`, each naming the criteria it covers. One task is one commit,
  and its subject starts with the task: `T1 ...`. A later correction: `T1 fix ...`. A healer's repair: `Repair ...`.
- A changed file that the plan does not name is a deviation: write it, with the reason, in `deviations.md` and in
  the commit. A new file that the plan does not name goes back to the plan.
- `critique.md`: the critic's report, unedited.
- A person who is not the author approves the plan and the test plan together, with one approving review on the
  open draft pull request. Never approve, dismiss or request a review yourself. No test and no code before that. A push of
  code does not cancel it; an edit to either file does, and so does GitHub giving no answer.
- Test titles start with the criterion ID: `R1.2 does not flag ...`.
- If a test fails, the product is wrong until a person says otherwise. Never skip a test or loosen a check.
- When a hook blocks you, fix the cause. Do not look for another way to make the same change.
- Use the named subagents (`critic`, `test-writer`, `verifier`), never a fork, and do not tell them your reasoning.
