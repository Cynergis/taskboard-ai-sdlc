/** CI: asks the gate question that fits the branch. Usage: node ci-gate.mjs <checkout of the change> */
import { resolve } from "node:path";
import { branchOf, parseBranch } from "./flow.mjs";
import { ask } from "./gate-question.mjs";

const root = resolve(process.argv[2]);
const { kind, feature } = parseBranch(branchOf(root));
const name = { spec: "spec_testable", build: "diff_matches_spec" }[kind];
const answer = name ? ask(name, feature, root) : { result: "pass", reason: `No gate question for a ${kind} branch` };
console.log(JSON.stringify({ question: name, ...answer }, null, 2));
process.exitCode = answer.result === "pass" ? 0 : 1;
