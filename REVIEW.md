# Review instructions

Report as Important:
- behaviour that differs from `specs/<feature>/spec.md`, naming the criterion ID
- a write that can fail after the user was told it worked, or that loses a task
- a time limit tested on one side only, or code that reads the clock directly
- user text placed in the page as HTML, or in SQL without a parameter
- a test that was skipped, or whose check was loosened

Report as a Nit: naming, small duplication. At most three.
Skip: formatting (ESLint covers it), `package-lock.json`, `specs/*/evidence/`.
