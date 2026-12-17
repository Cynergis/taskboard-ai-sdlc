/** HUMAN step: run this in your own terminal after reading the test plan. Claude is blocked from running it. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { branchOf, git, parseBranch, sha } from "./flow.mjs";

const root = process.cwd();
const { feature } = parseBranch(branchOf(root));
const plan = `specs/${feature}/test-plan.md`;
if (!feature || !existsSync(plan)) throw new Error(`No test plan found for branch "${branchOf(root)}"`);
if (!process.stdin.isTTY) throw new Error("Run this yourself, in a terminal");

console.log(readFileSync(plan, "utf8"));
const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question(`\nType "${feature}" to approve this test plan: `);
rl.close();
if (answer.trim() !== feature) throw new Error("Not approved");
writeFileSync(`specs/${feature}/test-plan.approved.json`, JSON.stringify({
  approvedBy: git(root, "config", "user.name").trim(),
  approvedAt: new Date().toISOString(),
  sha256: sha(readFileSync(plan, "utf8")),
}, null, 2) + "\n");
console.log("Approved. Any later edit to the test plan cancels this approval.");
