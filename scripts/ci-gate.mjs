/** CI: asks the gate question that fits the branch. Usage: node ci-gate.mjs <checkout of the change> */
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { branchOf, changedFiles, parseBranch, PRODUCT } from "./flow.mjs";
import { ask } from "./gate-question.mjs";

const root = resolve(process.argv[2]);
const { kind, feature } = parseBranch(branchOf(root));
// As at the stop gate: the code is compared with its spec once it is built and verified, not on each push of a draft.
const building = kind === "feature" && changedFiles(root).some((f) => PRODUCT.test(f))
  && existsSync(join(root, "specs", feature, "verification.md"));
const name = kind === "spec" ? "spec_testable" : building ? "diff_matches_spec" : undefined;
const answer = name ? ask(name, feature, root) : { result: "pass", reason: `No gate question for this ${kind} branch yet` };
console.log(JSON.stringify({ question: name, ...answer }, null, 2));
process.exitCode = answer.result === "pass" ? 0 : 1;
