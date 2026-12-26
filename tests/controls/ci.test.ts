import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { fakeGitHub } from "./github.js";

const SCRIPT = resolve(import.meta.dirname, "../../scripts/ci-trace.mjs");
const SPEC = "### R1: Flag\n- **R1.1** Given a, when b, then c.\n";
const PLAN = "| R1.1 | src/a.ts | tests/unit/a.test.ts |\n";

let root: string;
let github: ReturnType<typeof fakeGitHub>;
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "pipe" });
const put = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const commit = () => {
  git("add", "-A");
  git("commit", "-qm", "x", "--allow-empty");
};
/** What CI answers for the pull request of this branch: "" when it passes, its problems otherwise. */
function ci(draft: boolean) {
  const run = spawnSync("node", [SCRIPT], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, GITHUB_HEAD_REF: "", PR_DRAFT: String(draft), PATH: `${github.dir}:${process.env.PATH}` },
  });
  expect(run.status === 0).toBe(run.stderr === "");
  return run.stderr;
}
/** The work so far is committed, as for a push, and a person who is not the author approves it on GitHub. */
function approvePlan() {
  commit();
  github.reviews([github.review(git("rev-parse", "HEAD").toString().trim())]);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "controls-ci-"));
  github = fakeGitHub();
  git("init", "-qb", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "T");
  put("specs/f/spec.md", SPEC);
  commit();
  git("switch", "-qc", "feature/f");
  put("specs/f/plan.md", PLAN);
  put("specs/f/test-plan.md", "cases");
});

describe("traceability in CI, for the one pull request of a feature", () => {
  it("asks a draft that holds only the plan for the plan's depth", () => {
    expect(ci(true)).toBe("");
    put("specs/f/plan.md", "nothing mapped\n");
    expect(ci(true)).toContain("plan.md does not map R1.1");
  });

  it("refuses product files without a current approval of the plan and the test plan", () => {
    put("tests/unit/a.test.ts", 'it("R1.1 flags", () => {});\n');
    expect(ci(true)).toContain("without a current approval");
    approvePlan();
    expect(ci(true)).toBe("");
    put("specs/f/test-plan.md", "other cases");
    expect(ci(true)).toContain("without a current approval");
  });

  it("refuses product files when the spec is no longer the one merged to main", () => {
    approvePlan();
    put("tests/unit/a.test.ts", 'it("R1.1 flags", () => {});\n');
    expect(ci(true)).toBe("");
    put("specs/f/spec.md", "### R1: Flag\n- **R1.1** Given a, when b, then anything.\n");
    expect(ci(true)).toContain("spec.md is not the one merged to main");
  });

  it("asks a draft that holds code for a test per criterion, and not yet for the evidence", () => {
    approvePlan();
    put("src/a.ts", "x");
    expect(ci(true)).toContain("R1.1 has no test");
    put("tests/unit/a.test.ts", 'it("R1.1 flags", () => {});\n');
    expect(ci(true)).toBe("");
  });

  it("asks a pull request that is ready for review for the full depth", () => {
    approvePlan();
    put("tests/unit/a.test.ts", 'it("R1.1 flags", () => {});\n');
    expect(ci(false)).toContain("verification.md is missing");
    put("specs/f/verification.md", "| R1.1 | PASS | evidence/a.json | seen |\n");
    put("specs/f/evidence/a.json", "{}");
    expect(ci(false)).toBe("");
    expect(ci(true)).toBe("");
  });

  it("refuses product files and control files on any branch that may not carry them", () => {
    put(".claude/settings.json", "{}");
    expect(ci(true)).toContain("may not change: .claude/settings.json");
    git("switch", "-qc", "build/f");
    put("src/a.ts", "x");
    expect(ci(true)).toContain("src/a.ts");
  });
});
