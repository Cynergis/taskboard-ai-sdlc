# Taskboard

A small task tracker, used to teach the AI SDLC flow in `docs/playbook/`.

- `src/` the API (Fastify) and the store (SQLite). `public/` the web page, plain JavaScript.
- `npm run test:all` runs lint, types, unit, API and browser tests. `npm start` serves http://127.0.0.1:3000.
- Time is injected into `TaskStore`. Never call `Date.now()` or `new Date()` in a query or a rule.

## The flow

Work on one feature lives in `specs/<feature>/`. The branch name sets the stage:
`spec/<feature>`, `plan/<feature>`, `build/<feature>`. Control files change only on `chore/<name>`.

- `spec.md`: requirements as `### R1: ...`, acceptance criteria as `- **R1.1** Given ..., when ..., then ...`.
- `plan.md`: every criterion ID mapped to files and tests. `critique.md`: the critic's report, unedited.
- `test-plan.md`: the cases, by level. A person approves it with `npm run approve:test-plan`; never do it yourself.
- Test titles start with the criterion ID: `R1.2 does not flag ...`.
- If a test fails, the product is wrong until a person says otherwise. Never skip a test or loosen a check.
- When a hook blocks you, fix the cause. Do not look for another way to make the same change.
- Use the named subagents (`critic`, `test-writer`, `verifier`), never a fork, and do not tell them your reasoning.
