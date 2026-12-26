/** Facts about the flow, shared by the hooks, the scripts and CI. No model is used here. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const CAP = 3;

/** Paths a feature change may not touch. Changing one needs a chore/* branch of its own. */
export const FORBIDDEN = [
  /^\.claude\//, /^\.github\//, /^\.mcp\.json$/, /^\.gate\//, /^CLAUDE\.md$/, /^REVIEW\.md$/,
  /^scripts\/(flow|trace|gate-question|approve-test-plan|check-skips|ci-trace|ci-gate)\.mjs$/, /^scripts\/operate-/, /^tests\/controls\//,
  /^(eslint|vitest|playwright)\.config\./, /^tsconfig\.json$/,
];
export const PRODUCT = /^(src|public|tests)\//;

export function git(root, ...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}
const tryGit = (root, ...args) => {
  try { return git(root, ...args); } catch { return null; }
};

export function branchOf(root) {
  return (process.env.GITHUB_HEAD_REF || tryGit(root, "branch", "--show-current") || "").trim();
}

/**
 * "feature/F4-call-back" -> { kind: "feature", feature: "F4-call-back" }. One branch carries a feature from its plan
 * to its merge. "spec/<feature>" brings spec.md to main: it stands in for the feature gate of Spec Room.
 */
export function parseBranch(branch) {
  const [, kind, feature] = /^(spec|feature|chore)\/([A-Za-z0-9-]+)$/.exec(branch) ?? [];
  return { kind: kind ?? "other", feature };
}

/** Where approved work lives. Once GitHub is connected, only a merged pull request gets there. */
export function approvedRef(root) {
  return ["origin/main", "main"].find((ref) => tryGit(root, "rev-parse", "--verify", "--quiet", ref));
}

/** True when the file on disk is exactly the one that was merged. */
export function isMerged(root, path) {
  const ref = approvedRef(root);
  const merged = ref && tryGit(root, "show", `${ref}:${path}`);
  return merged != null && existsSync(join(root, path)) && merged === readFileSync(join(root, path), "utf8");
}

/** Files changed since the branch left the approved branch, uncommitted work included. */
export function changedFiles(root) {
  const base = tryGit(root, "merge-base", approvedRef(root) ?? "HEAD", "HEAD")?.trim();
  const tracked = base ? tryGit(root, "diff", "--name-only", base) ?? "" : "";
  const fresh = tryGit(root, "ls-files", "--others", "--exclude-standard") ?? "";
  return [...new Set(`${tracked}\n${fresh}`.split("\n").filter(Boolean))];
}

export const sha = (text) => createHash("sha256").update(text).digest("hex");

/** One fingerprint for the plan and the test plan: a person approves both at once, and an edit to either cancels it. */
export function planFingerprint(root, feature) {
  const files = ["plan.md", "test-plan.md"].map((name) => join(root, "specs", feature ?? "", name));
  if (!feature || !files.every((file) => existsSync(file))) return null;
  return sha(files.map((file) => readFileSync(file, "utf8")).join("\0"));
}

/** True when a person approved the plan and the test plan as they stand now. */
export function planApproved(root, feature) {
  const mark = join(root, "specs", feature ?? "", "test-plan.approved.json");
  const now = planFingerprint(root, feature);
  if (!now || !existsSync(mark)) return false;
  try { return JSON.parse(readFileSync(mark, "utf8")).sha256 === now; } catch { return false; }
}

export function testFiles(root, dir = "tests") {
  if (!existsSync(join(root, dir))) return [];
  return readdirSync(join(root, dir), { recursive: true })
    .map((f) => join(dir, f))
    .filter((f) => /\.(test|spec)\.ts$/.test(f) && !f.startsWith(join("tests", "controls")));
}
