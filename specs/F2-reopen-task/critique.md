Verdict: revise

One small gap in the test plan. The plan's design satisfies every criterion.

1. **R4.1 (also R4.2): the test can pass with the wrong button text.** `/Users/chihebdkhil/Downloads/AIDLC/specs/F2-reopen-task/test-plan.md`, "Browser", cases B1 and B2.
   - **What goes wrong:** R4.1 asks for two things: a button "Reopen", and an accessible name of "Reopen" followed by the title. B1 checks only the accessible name. The page sets that name with `aria-label` (`/Users/chihebdkhil/Downloads/AIDLC/public/app.js:44`), which overrides the visible text. A button that reads "Complete", or has no text, but carries the right `aria-label` would pass B1 and every other browser case.
   - **Same gap for "Complete":** B2 finds the "Complete" button by accessible name only. The existing browser tests that click "Complete" do the same. T3 moves that button onto the shared `taskButton(task, label, action)`, so a mistake in its visible text would also go unnoticed.
   - **Smallest fix:** in B1's expected result, add "and its visible text is exactly `Reopen`". In B2's, add "and its visible text is exactly `Complete`". `plan.md` needs no change.

**What I checked, with no finding**
- **Claims about the code:** I checked these against `src/tasks.ts`, `src/app.ts`, `src/db.ts`, `public/app.js`, `scripts/seed.ts` and `playwright.config.ts`, by reading only; I ran no tests. These hold:
  - `duplicateOf` is worked out on every read.
  - `duplicate_of` is written only at creation.
  - `idParams` refuses `abc` with 400.
  - An unknown route also answers 404, with a different body.
  - The browser tests share one database, seeded once, with one worker.
- **Coverage:** every criterion from R1.1 to R4.5 has a case, including the repeat, 404 and 400 cases.
- **Scope:** I found no work that the spec does not ask for.
- **Tasks:** T1 covers seven criteria, but they rest on one SQL statement and one route, so splitting it would only separate tests from their code. T2 and T3 each wait only for T1, which comes before them.
- **Files:** I found no missing file or test.
