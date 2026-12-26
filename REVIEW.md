# Review instructions

Report as Important:
- behaviour that differs from `specs/<feature>/spec.md`, naming the criterion ID
- a write that can fail after the user was told it worked, or that loses a task
- a time limit tested on one side only, or code that reads the clock directly
- user text placed in the page as HTML, or in SQL without a parameter
- a test that was skipped, or whose check was loosened
- a changed file that `plan.md` does not name and `deviations.md` does not explain, or a reason there that does not hold
- a commit that starts with `Repair` and changes what a browser test checks, or what it checks it on

Report as a Nit: naming, small duplication. At most three.
Skip: formatting (ESLint covers it), `package-lock.json`, `specs/*/evidence/`.
