import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { fakeGitHub } from "./github.js";

const SCRIPT = resolve(import.meta.dirname, "../../scripts/ci-trace.mjs");
const SPEC = "### R1: Flag\n- **R1.1** Given a, when b, then c.\n";
const PLAN = "### T1: Flag\n| R1.1 | src/a.ts | tests/unit/a.test.ts |\n";

let root: string;
let github: ReturnType<typeof fakeGitHub>;
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "pipe" });
const put = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const commit = (subject = "T1 flag") => {
  git("add", "-A");
  git("commit", "-qm", subject, "--allow-empty");
};
const head = () => git("rev-parse", "HEAD").toString().trim();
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
  git("add", "specs");
  git("commit", "-qm", "Write the plan and the test plan", "--allow-empty");
  github.reviews([github.review(head())]);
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
    expect(ci(false)).toContain("T1 has no commit");
    commit();
    put("specs/f/verification.md", "| R1.1 | PASS | evidence/a.json | seen |\n");
    put("specs/f/evidence/a.json", JSON.stringify({ commit: head() }));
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

describe("what Build and Verify must leave behind", () => {
  const TEST = 'it("R1.1 flags", () => {\n  const row = page.getByText("old");\n  expect(row).toBe(1);\n});\n';
  /** The plan is approved, and task T1 is built and committed with its test. */
  function built() {
    approvePlan();
    put("src/a.ts", "x");
    put("tests/unit/a.test.ts", TEST);
    commit("T1 flag duplicates");
  }

  it("wants the plan cut into tasks, each naming a criterion it covers", () => {
    put("specs/f/plan.md", "| R1.1 | src/a.ts | tests/unit/a.test.ts |\n");
    expect(ci(true)).toContain("plan.md names no task");
    put("specs/f/plan.md", `${PLAN}### T2: Tidy\nnothing named\n### T2: Again\n## Map\n| R1.1 | src/a.ts |\n`);
    const said = ci(true);
    expect(said).toContain("T2 names no criterion");
    expect(said).toContain("T2 is defined twice");
  });

  it("wants each commit that changes product files to name its task", () => {
    built();
    expect(ci(true)).toBe("");
    put("src/a.ts", "y");
    commit("tidy up");
    expect(ci(true)).toContain('"tidy up" changes product files and names no task');
  });

  it("takes one commit per task, and a later correction that says so", () => {
    built();
    put("src/a.ts", "y");
    commit("T1 fix the boundary found in Verify");
    expect(ci(true)).toBe("");
    put("src/a.ts", "z");
    commit("T1 more");
    expect(ci(true)).toContain("T1 has 2 commits");
  });

  it("does not ask a commit that changes no product file for a task, and counts a task that changes none", () => {
    put("specs/f/plan.md", `${PLAN}### T2: Seed data for R1.1\nscripts/seed.ts\n`);
    built();
    put("specs/f/critique.md", "No findings");
    commit("Answer the critic");
    expect(ci(true)).toBe("");
    put("specs/f/verification.md", "| R1.1 | PASS | evidence/a.json | seen |\n");
    put("specs/f/evidence/a.json", JSON.stringify({ commit: head() }));
    expect(ci(false)).toContain("T2 has no commit");
    put("scripts/seed.ts", "x");
    commit("T2 seed data");
    expect(ci(false)).toBe("");
  });

  it("sees a product file that a commit moves away", () => {
    built();
    git("mv", "src/a.ts", "docs-a.ts");
    commit("tidy");
    expect(ci(true)).toContain('"tidy" changes product files and names no task');
  });

  it("wants a changed file that the plan does not name written down, and sends a new one back to the plan", () => {
    git("switch", "-q", "main");
    put("src/old.ts", "x");
    commit("before");
    git("switch", "-q", "feature/f");
    git("merge", "-q", "main");
    built();
    put("src/old.ts", "y");
    expect(ci(true)).toContain("src/old.ts changed and no task of plan.md names it");
    put("specs/f/deviations.md", "- src/old.ts: its export is needed by src/a.ts\n");
    commit("T1 fix: use the old export");
    expect(ci(true)).toBe("");
    put("src/new.ts", "x");
    expect(ci(true)).toContain("src/new.ts is a new file that no task of plan.md names");
  });

  it("does not take a file as named when the plan mentions it outside its tasks", () => {
    git("switch", "-q", "main");
    put("src/old.ts", "x");
    commit("before");
    git("switch", "-q", "feature/f");
    git("merge", "-q", "main");
    put("specs/f/plan.md", `${PLAN}## Notes\nNo change to src/old.ts.\n`);
    built();
    expect(ci(true)).toBe("");
    put("src/old.ts", "y");
    expect(ci(true)).toContain("src/old.ts changed and no task of plan.md names it");
  });

  it("checks a changed file outside the product code too, and leaves the feature's own folder alone", () => {
    built();
    put("specs/f/critique.md", "No findings");
    expect(ci(true)).toBe("");
    put("docs/run.md", "a log");
    expect(ci(true)).toContain("docs/run.md is a new file that no task of plan.md names");
  });

  it("lets a repair change how a browser test finds an element, and nothing that it checks", () => {
    put("specs/f/plan.md", `${PLAN}| R1.1 | public/a.js | tests/browser/a.spec.ts |\n`);
    built();
    put("tests/browser/a.spec.ts", TEST);
    commit("T1 fix: add the browser test");
    put("tests/browser/a.spec.ts", TEST.replace('getByText("old")', 'getByRole("row")'));
    commit("Repair the row locator");
    expect(ci(true)).toBe("");
    put("tests/browser/a.spec.ts", TEST.replace("toBe(1)", "toBe(2)"));
    commit("Repair again");
    expect(ci(true)).toContain('"Repair again" is a repair, and in tests/browser/a.spec.ts it changes more');
    git("reset", "-q", "--hard", "HEAD~1");
    put("src/a.ts", "y");
    commit("Repair the code");
    expect(ci(true)).toContain('"Repair the code" is a repair, and in src/a.ts');
  });

  it("does not take another feature's test with the same ID", () => {
    approvePlan();
    put("src/a.ts", "x");
    put("tests/unit/other.test.ts", TEST);
    expect(ci(true)).toContain("R1.1 has no test");
    put("tests/unit/a.test.ts", TEST);
    expect(ci(true)).not.toContain("R1.1 has no test");
  });

  it("refuses evidence older than the code, and does not count what main brought in", () => {
    built();
    const taken = head();
    put("specs/f/verification.md", "| R1.1 | PASS | evidence/a.png | seen |\n");
    put("specs/f/evidence/a.png", "");
    expect(ci(false)).toContain("R1.1 needs a .json evidence file");
    put("specs/f/verification.md", "| R1.1 | PASS | evidence/a.json evidence/a.png | seen |\n");
    put("specs/f/evidence/a.json", JSON.stringify({ commit: taken }));
    commit("Add the verification report");
    expect(ci(false)).toBe("");
    git("switch", "-q", "main");
    put("src/elsewhere.ts", "x");
    commit("another feature");
    git("switch", "-q", "feature/f");
    git("merge", "-q", "main");
    expect(ci(false)).toBe("");
    put("src/a.ts", "y");
    commit("T1 fix after the review");
    expect(ci(false)).toContain("evidence/a.json is older than the code. Changed since");
    put("specs/f/evidence/a.json", JSON.stringify({ commit: head() }));
    expect(ci(false)).toBe("");
    put("src/b.ts", "not committed yet");
    expect(ci(false)).toContain("Changed since");
    git("add", "-A");
    git("stash", "-q");
    const later = head();
    git("reset", "-q", "--hard", "HEAD~1");
    put("specs/f/evidence/a.json", JSON.stringify({ commit: later }));
    expect(ci(false)).toContain("which is not a commit of this branch");
  });
});
