/**
 * CI: checks traceability to the depth that this pull request calls for. A feature has one pull request, a draft
 * until Ship: its depth follows what the branch holds, and a pull request that is ready for review gets the full depth.
 */
import { branchOf, changedFiles, FORBIDDEN, isMerged, parseBranch, planApproval, PRODUCT } from "./flow.mjs";
import { trace } from "./trace.mjs";

const root = process.cwd();
const { kind, feature } = parseBranch(branchOf(root));
const changed = changedFiles(root);
const problems = [];
if (kind !== "chore") {
  const bad = changed.filter((f) => FORBIDDEN.some((p) => p.test(f)) || (kind !== "feature" && PRODUCT.test(f)));
  if (bad.length) problems.push(`A ${kind} branch may not change: ${bad.join(", ")}`);
}
const building = kind === "feature" && changed.some((f) => PRODUCT.test(f));
if (building && !isMerged(root, `specs/${feature}/spec.md`)) problems.push(`specs/${feature}/spec.md is not the one merged to main, and product files changed`);
const approval = building ? planApproval(root, feature) : { ok: true };
if (!approval.ok) problems.push(`Product files changed without a current approval of the plan and the test plan. ${approval.reason}`);
const ready = process.env.PR_DRAFT !== "true";
const level = { spec: "spec", feature: building ? (ready ? "full" : "tests") : (ready ? "full" : "plan") }[kind];
if (level) problems.push(...trace(root, feature, level).problems);
for (const p of problems) console.error(`PROBLEM ${p}`);
console.log(problems.length ? "Failed" : `Passed (${level ?? "nothing to trace"})`);
process.exitCode = problems.length ? 1 : 0;
