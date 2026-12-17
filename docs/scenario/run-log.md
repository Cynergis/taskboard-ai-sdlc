# Run log

What happened when the scenario was run, in order, failures included. Started 17 December 2026 with Claude Code
2.1.351, Playwright 1.64.0, Node 23.11 and gh 2.108.0 on macOS.

## Setup

| # | What happened | What was changed |
|---|---|---|
| S1 | Claude Code 2.1.300 and gh 2.48.0 were too old for `/ship` (it needs 2.1.333 and 2.63). | Updated both. |
| S2 | Vitest 3 works on Node 23 but carries critical advisories, which a dependency scan should reject. | Moved to Vitest 5. It supports Node 22, 24 and 26; Node 23 gives no support promise but ran. |
| S3 | npm 10.9.2 failed to install Vitest 5: `Cannot read properties of null (reading 'edgesOut')`. | Installed once with npm 11. `npm ci` works with npm 10 from the lockfile. |
| S4 | The first browser test failed: the label wrapped the dropdown, so its accessible name held the options too. | Fixed the page, not the test. |
| S5 | `npx playwright init-agents --loop=claude` wrote three agents and `.mcp.json`. The healer's own prompt tells it to fix "assertions and expected values", and to mark a test `test.fixme()` if it thinks the product is broken. | A hook sends both kinds of edit to a person, and `npm run lint` fails on a skipped test. |
| S6 | The edit hook blocked a harmless command because it merely contained the words of the approval command. | Narrowed the rule to running the command or writing its file. |
| S7 | The Stop hook crashed in three of its first tests. Claude Code ignores a Stop hook that crashes, so the gate would have stood open. | Fixed the causes. A crash now counts as a failed round. |
| S8 | Playwright's generator writes test files through its own tool, `generator_write_test`, which Playwright labels "readOnly". A hook on `Edit` and `Write` never sees it. | Added that tool to the hook's matcher, with a test. |
| S9 | The `claude` command line had an expired sign-in: `OAuth session expired and could not be refreshed`. | HUMAN: `claude auth login`. |

Control tests after setup: 17 of 17 pass (`npm run test:controls`). They use a fake model, so they prove the
hooks' logic and not a real model's judgement.
