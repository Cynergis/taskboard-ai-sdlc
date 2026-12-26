/**
 * Stop: Claude may not finish a stage while its checks fail. Code checks run first, then the gate question.
 * After three failed rounds in a row it lets go and calls for a person.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { branchOf, CAP, changedFiles, FORBIDDEN, isMerged, parseBranch, planApproval, PRODUCT, sha } from "../../scripts/flow.mjs";
import { ask } from "../../scripts/gate-question.mjs";
import { trace } from "../../scripts/trace.mjs";

const input = JSON.parse(readFileSync(0, "utf8"));
const root = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
const branch = branchOf(root);
const { kind, feature } = parseBranch(branch);
const changed = changedFiles(root);
const has = (file) => existsSync(join(root, "specs", feature ?? "", file));

const stateFile = join(root, ".gate/state.json");
const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, "utf8")) : {};
const mine = (state[branch] ??= { failures: 0, answers: {} });
mkdirSync(join(root, ".gate"), { recursive: true });

// Claude Code ignores a Stop hook that crashes, which would open the gate. A crash here counts as a failed round.
process.on("uncaughtException", (error) => finish(`The gate itself crashed, so nothing was checked: ${error.message}`, "gate"));

function finish(problem, gate) {
  mine.failures = problem ? mine.failures + 1 : 0;
  const escalate = mine.failures >= CAP;
  appendFileSync(join(root, ".gate/log.jsonl"), JSON.stringify({
    at: new Date().toISOString(), branch, gate, result: problem ? (escalate ? "to a person" : "block") : "pass", round: mine.failures, problem,
  }) + "\n");
  if (escalate) mine.failures = 0;
  writeFileSync(stateFile, JSON.stringify(state, null, 2));
  if (escalate) console.log(JSON.stringify({ systemMessage: `NEEDS A PERSON: the ${gate} gate failed ${CAP} times in a row.\n${problem}` }));
  else if (problem) console.log(JSON.stringify({ decision: "block", reason: `${gate} gate, round ${mine.failures} of ${CAP}:\n${problem}` }));
  process.exit(0);
}

function question(name) {
  const key = sha(changed.filter((f) => existsSync(join(root, f))).map((f) => f + readFileSync(join(root, f), "utf8")).join("\0"));
  const known = mine.answers[name];
  const answer = known?.key === key ? known : { ...ask(name, feature, root), key };
  if (answer !== known) appendFileSync(join(root, ".gate/log.jsonl"), JSON.stringify({ at: new Date().toISOString(), branch, question: name, ...answer, key: undefined }) + "\n");
  if (answer.result !== "error") mine.answers[name] = answer;
  if (answer.result !== "pass") finish(answer.reason, name);
}

// The stage of a feature branch is read from what exists, not from its name: no product file yet means Plan.
const product = changed.filter((f) => PRODUCT.test(f));

// These catch what the edit hook cannot see, such as a file changed through a shell command.
if (kind !== "chore") {
  const forbidden = changed.filter((f) => FORBIDDEN.some((p) => p.test(f)));
  if (forbidden.length) finish(`Control files changed on a feature branch: ${forbidden.join(", ")}. Undo these changes.`, "forbidden path");
  if (kind !== "feature" && product.length) finish(`Product files changed outside a feature/* branch: ${product.join(", ")}. Undo these changes.`, "forbidden path");
  if (kind === "feature" && product.length && !isMerged(root, `specs/${feature}/spec.md`))
    finish(`specs/${feature}/spec.md is not the one merged to main, and product files changed. Undo the change to the spec: a new spec goes through spec/<feature> first.`, "spec");
  const approval = kind === "feature" && product.length ? planApproval(root, feature) : { ok: true };
  if (!approval.ok)
    finish(`Product files changed without a current approval of the plan and the test plan: ${product.join(", ")}. ${approval.reason}.${approval.merged ? "" : " Undo these changes, or ask the reviewing engineer to approve again on GitHub."}`, "plan approval");
}

if (kind === "spec" && has("spec.md")) {
  const { problems } = trace(root, feature, "spec");
  if (problems.length) finish(problems.join("\n"), "traceability");
  question("spec_testable");
}

if (kind === "feature" && has("plan.md") && !product.length) {
  const { problems } = trace(root, feature, "plan");
  if (problems.length) finish(problems.join("\n"), "traceability");
  if (!has("test-plan.md")) finish("specs/" + feature + "/test-plan.md is missing: the test plan is written in Plan, and approved with the plan.", "test plan");
  if (!has("critique.md")) finish("specs/" + feature + "/critique.md is missing: have the critic subagent review the plan and the test plan.", "critic");
}

if (kind === "feature" && product.length) {
  // Its own port and results folder: a test run that the feature engineer started may be going on at the same time.
  const run = spawnSync("npm", ["run", "--silent", "test:all"], { cwd: root, encoding: "utf8", env: { ...process.env, E2E_PORT: "4199", E2E_OUT: ".gate/test-results" } });
  if (run.status !== 0) finish(`The checks fail. Fix the product, not the tests.\n${(run.stdout + run.stderr).slice(-5000)}`, "tests");
  const { problems } = trace(root, feature, has("verification.md") ? "full" : "tests");
  if (problems.length) finish(problems.join("\n"), "traceability");
  if (has("verification.md")) question("diff_matches_spec");
}
finish(null, kind);
