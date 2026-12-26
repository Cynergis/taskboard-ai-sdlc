/** Facts about the flow, shared by the hooks, the scripts and CI. No model is used here. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const CAP = 3;

/** Paths a feature change may not touch. Changing one needs a chore/* branch of its own. */
export const FORBIDDEN = [
  /^\.claude\//, /^\.github\//, /^\.mcp\.json$/, /^\.gate\//, /^CLAUDE\.md$/, /^REVIEW\.md$/,
  /^scripts\/(flow|trace|gate-question|check-skips|ci-trace|ci-gate)\.mjs$/, /^scripts\/operate-/, /^tests\/controls\//,
  /^(eslint|vitest|playwright)\.config\./, /^tsconfig\.json$/,
];
export const PRODUCT = /^(src|public|tests)\//;

export function git(root, ...args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}
export const tryGit = (root, ...args) => {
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
/** Where this branch left the approved branch. */
export function baseOf(root) {
  return tryGit(root, "merge-base", approvedRef(root) ?? "HEAD", "HEAD")?.trim();
}

export function changedFiles(root) {
  const base = baseOf(root);
  const tracked = base ? tryGit(root, "diff", "--no-renames", "--name-only", base) ?? "" : "";
  const fresh = tryGit(root, "ls-files", "--others", "--exclude-standard") ?? "";
  return [...new Set(`${tracked}\n${fresh}`.split("\n").filter(Boolean))];
}

export const sha = (text) => createHash("sha256").update(text).digest("hex");

/** Asks GitHub, through the gh command. Throws when GitHub cannot be reached or refuses. At most three calls of 5 seconds fit in the hook's 20. */
function gh(root, ...args) {
  return JSON.parse(execFileSync("gh", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 5000 }));
}

const PLAN_FILES = ["plan.md", "test-plan.md"];
const MAY_APPROVE = ["OWNER", "MEMBER", "COLLABORATOR"];

/**
 * Whether a person approved the plan and the test plan as they stand now. The approval is a review on the feature's
 * pull request, by someone who is not its author. It holds while both files are the ones of the reviewed commit.
 * GitHub dismisses an approval at each new push: that does not cancel it here, an edit to either file does.
 * Returns { ok, reason }, and merged: true when the pull request is merged. When GitHub does not answer, the answer is no.
 * Limits: a pull request from a fork is not found, so it is never approved. "May write" is read from the reviewer's
 * association with the repository; the ruleset on main checks real write access before anything merges.
 */
export function planApproval(root, feature) {
  const no = (reason) => ({ ok: false, reason });
  const disk = PLAN_FILES.map((name) => join(root, "specs", feature ?? "", name));
  if (!feature || !disk.every((file) => existsSync(file))) return no(`specs/${feature}/plan.md and test-plan.md must both exist`);
  let pr, reviews, timeline;
  try {
    pr = gh(root, "pr", "view", branchOf(root), "--json", "number,author,state,isDraft");
    reviews = gh(root, "api", "--paginate", "--slurp", `repos/{owner}/{repo}/pulls/${pr.number}/reviews`).flat();
    if (reviews.some((r) => r.state === "DISMISSED"))
      timeline = gh(root, "api", "--paginate", "--slurp", `repos/{owner}/{repo}/issues/${pr.number}/timeline`).flat();
  } catch (error) {
    const said = String(error.stderr || error.message).trim().split("\n")[0];
    return no(`GitHub gave no answer about this branch's pull request, so nothing is taken as approved (${said}). Push the branch, open its draft pull request, and check that gh is signed in.`);
  }
  if (pr.state === "MERGED") return { ok: false, merged: true, reason: `Pull request ${pr.number} is merged, so this branch is finished and its work is on main. Switch to main, and start the next change from there` };
  if (pr.state !== "OPEN") return no(`Pull request ${pr.number} is ${String(pr.state).toLowerCase()}, so its approvals no longer count. Open a new draft pull request for this branch`);
  // While the pull request is a draft, each reviewer's last word counts: an approval followed by a request for changes
  // is not an approval. Once it is ready for review, a request for changes is about the code, and the plan stays approved.
  const counted = pr.isDraft ? ["APPROVED", "CHANGES_REQUESTED", "DISMISSED"] : ["APPROVED", "DISMISSED"];
  const last = new Map();
  for (const r of reviews)
    if (counted.includes(r.state) && r.user?.login !== pr.author?.login && MAY_APPROVE.includes(r.author_association))
      last.set(r.user?.login, r);
  // A dismissed approval still counts only when a push dismissed it, not when a person took it back.
  const byPush = (r) => timeline.some((e) => e.event === "review_dismissed" && e.dismissed_review?.review_id === r.id && e.dismissed_review?.dismissal_commit_id);
  const approvals = [...last.values()].filter((r) => r.state === "APPROVED" || (r.state === "DISMISSED" && byPush(r)));
  if (!approvals.length) return no(`Pull request ${pr.number} has no approval of the plan and the test plan by a person who is not its author`);
  const here = approvals.filter((r) => tryGit(root, "cat-file", "-e", `${r.commit_id}^{commit}`) != null);
  if (!here.length) return no(`The commit that was approved on pull request ${pr.number} is not in this checkout (${approvals[0].commit_id.slice(0, 8)}), so the files cannot be compared. Fetch the branch`);
  const unchanged = (r) => PLAN_FILES.every((name, i) => tryGit(root, "show", `${r.commit_id}:specs/${feature}/${name}`) === readFileSync(disk[i], "utf8"));
  if (!here.some(unchanged)) return no(`specs/${feature}/plan.md or test-plan.md changed since pull request ${pr.number} was approved, so the approval no longer holds`);
  return { ok: true, reason: `Approved on pull request ${pr.number}` };
}

export function testFiles(root, dir = "tests") {
  if (!existsSync(join(root, dir))) return [];
  return readdirSync(join(root, dir), { recursive: true })
    .map((f) => join(dir, f))
    .filter((f) => /\.(test|spec)\.ts$/.test(f) && !f.startsWith(join("tests", "controls")));
}

/** Everything a test checks, with locators and layout left out: the matcher calls, and any skip. */
export function assertions(source) {
  const found = [];
  for (const m of source.matchAll(/\.(?:not\.)?to[A-Z]\w*\(|\b(?:test|it|describe)(?:\.\w+)*\.(?:skip|fixme|only|fail|todo)\b|\bassert\w*(?:\.\w+)?\(/g)) {
    let end = m.index + m[0].length;
    if (m[0].endsWith("(")) for (let depth = 1; depth && end < source.length; end++) depth += { "(": 1, ")": -1 }[source[end]] ?? 0;
    found.push(source.slice(m.index, end).replace(/\s+/g, " "));
  }
  return found.join("\n");
}
