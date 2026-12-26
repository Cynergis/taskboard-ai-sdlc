/** HUMAN step: run this in your own terminal after reading the plan and the test plan. Claude is blocked from running it. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { branchOf, git, parseBranch, planFingerprint } from "./flow.mjs";

const root = process.cwd();
const { feature } = parseBranch(branchOf(root));
const files = [`specs/${feature}/plan.md`, `specs/${feature}/test-plan.md`];
if (!feature || !files.every((file) => existsSync(file))) throw new Error(`No plan and test plan found for branch "${branchOf(root)}"`);
if (!process.stdin.isTTY) throw new Error("Run this yourself, in a terminal");

// Taken before the files are shown: what is recorded is what the person read, not what is on disk when they answer.
const shown = planFingerprint(root, feature);
for (const file of files) console.log(`\n===== ${file} =====\n${readFileSync(file, "utf8")}`);
const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question(`\nType "${feature}" to approve this plan and this test plan: `);
rl.close();
if (answer.trim() !== feature) throw new Error("Not approved");
if (planFingerprint(root, feature) !== shown) throw new Error("Not approved: the plan or the test plan changed while you were reading. Run this again.");
writeFileSync(`specs/${feature}/test-plan.approved.json`, JSON.stringify({
  approvedBy: git(root, "config", "user.name").trim(),
  approvedAt: new Date().toISOString(),
  sha256: shown,
}, null, 2) + "\n");
console.log("Approved. Any later edit to the plan or the test plan cancels this approval.");
