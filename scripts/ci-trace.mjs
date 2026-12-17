/** CI: checks traceability to the depth that this pull request's branch calls for. */
import { branchOf, changedFiles, FORBIDDEN, parseBranch, PRODUCT } from "./flow.mjs";
import { trace } from "./trace.mjs";

const root = process.cwd();
const { kind, feature } = parseBranch(branchOf(root));
const changed = changedFiles(root);
const problems = [];
if (kind !== "chore") {
  const bad = changed.filter((f) => FORBIDDEN.some((p) => p.test(f)) || (kind !== "build" && PRODUCT.test(f)));
  if (bad.length) problems.push(`A ${kind} branch may not change: ${bad.join(", ")}`);
}
const level = { spec: "spec", plan: "plan", build: "full" }[kind];
if (level) problems.push(...trace(root, feature, level).problems);
for (const p of problems) console.error(`PROBLEM ${p}`);
console.log(problems.length ? "Failed" : `Passed (${level ?? "nothing to trace"})`);
process.exitCode = problems.length ? 1 : 0;
