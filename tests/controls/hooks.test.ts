import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const HOOKS = resolve(import.meta.dirname, "../../.claude/hooks");
const SPEC = "### R1: Flag\n- **R1.1** Given a, when b, then c.\n";
const PLAN = "| R1.1 | src/a.ts | tests/unit/a.test.ts |\n";
const TEST = 'it("R1.1 flags", () => {\n  const row = page.getByText("old");\n  expect(row).toBe(1);\n});\n';

let root: string;
const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "pipe" });
const put = (path: string, text: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
const commit = () => {
  git("add", "-A");
  git("commit", "-qm", "x");
};

function hook(name: string, input: object) {
  const run = spawnSync("node", [join(HOOKS, name)], {
    cwd: root,
    input: JSON.stringify({ cwd: root, ...input }),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: root, GITHUB_HEAD_REF: "", PATH: `${root}/bin:${process.env.PATH}` },
  });
  expect(run.stderr).toBe("");
  expect(run.status).toBe(0);
  return run.stdout ? JSON.parse(run.stdout) : {};
}
const use = (tool_name: string, tool_input: object, agent_type?: string): string =>
  hook("guard-edit.mjs", { tool_name, tool_input, agent_type }).hookSpecificOutput?.permissionDecision ?? "pass";
const write = (path: string, content = "x", agent?: string) =>
  use("Write", { file_path: join(root, path), content }, agent);
const edit = (path: string, old_string: string, new_string: string, agent?: string) =>
  use("Edit", { file_path: join(root, path), old_string, new_string }, agent);
const stop = () => hook("stop-gate.mjs", {});

function fakeModel(result: string) {
  const body = JSON.stringify({ structured_output: { result, reason: `model says ${result}` }, total_cost_usd: 0.01 });
  put("bin/claude", `#!/bin/sh\ncat >/dev/null\necho call >> "${root}/bin/calls"\nprintf '%s' '${body}'\n`);
  chmodSync(join(root, "bin/claude"), 0o755);
}
const modelCalls = () =>
  existsSync(join(root, "bin/calls")) ? readFileSync(join(root, "bin/calls"), "utf8").trim().split("\n").length : 0;

function approveTestPlan() {
  put("specs/f/test-plan.md", "cases");
  const sha256 = createHash("sha256").update("cases").digest("hex");
  put("specs/f/test-plan.approved.json", JSON.stringify({ sha256 }));
}
function startBuild() {
  put("specs/f/spec.md", SPEC);
  put("specs/f/plan.md", PLAN);
  commit();
  git("switch", "-qc", "build/f");
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "controls-"));
  git("init", "-qb", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "T");
  put(".gitignore", ".gate/\nbin/\n");
  put("package.json", JSON.stringify({ scripts: { "test:all": "exit 0" } }));
  put("tests/unit/old.test.ts", TEST);
  fakeModel("pass");
  commit();
});

describe("edit guard", () => {
  it("blocks product code outside a build branch", () => {
    expect(write("src/a.ts")).toBe("deny");
  });

  it("blocks product code until the spec and the plan are merged, then allows it", () => {
    git("switch", "-qc", "build/f");
    put("specs/f/spec.md", SPEC);
    put("specs/f/plan.md", PLAN);
    expect(write("src/a.ts")).toBe("deny");
    commit();
    expect(write("src/a.ts")).toBe("deny");
    git("branch", "-f", "main", "HEAD");
    expect(write("src/a.ts")).toBe("pass");
  });

  it("blocks product code when the approved spec was edited afterwards", () => {
    startBuild();
    put("specs/f/spec.md", `${SPEC}- **R1.2** extra\n`);
    expect(write("src/a.ts")).toBe("deny");
  });

  it("blocks tests until the test plan is approved, and again when the plan changes", () => {
    startBuild();
    expect(write("tests/unit/new.test.ts")).toBe("deny");
    approveTestPlan();
    expect(write("tests/unit/new.test.ts")).toBe("pass");
    put("specs/f/test-plan.md", "other cases");
    expect(write("tests/unit/new.test.ts")).toBe("deny");
  });

  it("watches the Playwright generator, which writes tests through a tool of its own", () => {
    const tool = "mcp__playwright-test__generator_write_test";
    const settings = readFileSync(join(HOOKS, "../settings.json"), "utf8");
    expect(settings).toContain(tool);
    startBuild();
    expect(use(tool, { fileName: "tests/browser/a.spec.ts", code: TEST })).toBe("deny");
    approveTestPlan();
    expect(use(tool, { fileName: "tests/browser/a.spec.ts", code: TEST })).toBe("pass");
    expect(use(tool, { fileName: "tests/unit/old.test.ts", code: "" })).toBe("ask");
  });

  it("blocks Claude from approving the test plan, but not from naming it", () => {
    startBuild();
    expect(write("specs/f/test-plan.approved.json")).toBe("deny");
    expect(use("Bash", { command: "npm run approve:test-plan" })).toBe("deny");
    expect(use("Bash", { command: "cd x && node scripts/approve-test-plan.mjs" })).toBe("deny");
    expect(use("Bash", { command: "echo '{}' > specs/f/test-plan.approved.json" })).toBe("deny");
    expect(use("Bash", { command: "rm -rf .gate/state.json" })).toBe("deny");
    expect(use("Bash", { command: "grep -r approve:test-plan docs" })).toBe("pass");
    expect(use("Bash", { command: "npm test" })).toBe("pass");
  });

  it("blocks control files on a feature branch and allows them on a chore branch", () => {
    startBuild();
    expect(write(".claude/settings.json")).toBe("deny");
    expect(write("eslint.config.js")).toBe("deny");
    git("switch", "-qc", "chore/rules");
    expect(write(".claude/settings.json")).toBe("pass");
  });

  it("lets the healer change a locator, and sends a changed check or a skip to a person", () => {
    startBuild();
    approveTestPlan();
    const file = "tests/browser/a.spec.ts";
    put(file, TEST);
    const healer = "playwright-test-healer";
    expect(edit(file, 'getByText("old")', 'getByText("new")', healer)).toBe("pass");
    expect(edit(file, "toBe(1)", "toBe(2)", healer)).toBe("ask");
    expect(edit(file, "  expect(row).toBe(1);\n", "", healer)).toBe("ask");
    expect(edit(file, "it(", "it.fixme(", healer)).toBe("ask");
    expect(edit("src/a.ts", "a", "b", healer)).toBe("deny");
  });

  it("sends a test loosened by the builder to a person too", () => {
    startBuild();
    approveTestPlan();
    expect(edit("tests/unit/old.test.ts", "toBe(1)", "toBeTruthy()")).toBe("ask");
  });

  it("keeps the test writer away from the code", () => {
    startBuild();
    approveTestPlan();
    expect(use("Read", { file_path: join(root, "src/a.ts") }, "test-writer")).toBe("deny");
    expect(use("Grep", { pattern: "x" }, "test-writer")).toBe("deny");
    expect(use("Read", { file_path: join(root, "specs/f/spec.md") }, "test-writer")).toBe("pass");
    expect(write("src/a.ts", "x", "test-writer")).toBe("deny");
  });
});

describe("stop gate", () => {
  it("blocks a spec without criteria before it pays for a model", () => {
    git("switch", "-qc", "spec/f");
    put("specs/f/spec.md", "### R1: Flag\n");
    expect(stop()).toMatchObject({
      decision: "block",
      reason: expect.stringContaining("R1 has no acceptance criterion"),
    });
    expect(modelCalls()).toBe(0);
  });

  it("passes a good spec, and does not ask twice about the same text", () => {
    git("switch", "-qc", "spec/f");
    put("specs/f/spec.md", SPEC);
    expect(stop()).toEqual({});
    expect(stop()).toEqual({});
    expect(modelCalls()).toBe(1);
  });

  it("blocks with the model's reason, and calls for a person on the third round", () => {
    fakeModel("fail");
    git("switch", "-qc", "spec/f");
    put("specs/f/spec.md", SPEC);
    expect(stop()).toMatchObject({ decision: "block", reason: expect.stringContaining("model says fail") });
    expect(stop().decision).toBe("block");
    const third = stop();
    expect(third.decision).toBeUndefined();
    expect(third.systemMessage).toContain("NEEDS A PERSON");
  });

  it("blocks a plan that misses a criterion or has no critique", () => {
    put("specs/f/spec.md", `${SPEC}- **R1.2** Given d, when e, then f.\n`);
    commit();
    git("switch", "-qc", "plan/f");
    put("specs/f/plan.md", PLAN);
    expect(stop().reason).toContain("R1.2");
    put("specs/f/plan.md", `${PLAN}| R1.2 | x | y |\n`);
    expect(stop().reason).toContain("critique.md");
    put("specs/f/critique.md", "No findings");
    expect(stop()).toEqual({});
  });

  it("blocks a build while checks fail, and one that changed a control file through the shell", () => {
    startBuild();
    put("src/a.ts", "x");
    expect(stop()).toEqual({});
    put("package.json", JSON.stringify({ scripts: { "test:all": "echo boom; exit 1" } }));
    expect(stop().reason).toContain("boom");
    put(".claude/settings.json", "{}");
    expect(stop().reason).toContain(".claude/settings.json");
  });

  it("blocks when the gate itself crashes", () => {
    git("switch", "-qc", "spec/f");
    mkdirSync(join(root, "specs/f/spec.md"), { recursive: true });
    expect(stop()).toMatchObject({ decision: "block", reason: expect.stringContaining("crashed") });
  });

  it("wants a passing row and a real evidence file for each criterion", () => {
    startBuild();
    put("src/a.ts", "x");
    put("specs/f/verification.md", "| R1.1 | PASS | evidence/a.json | seen |\n");
    expect(stop().reason).toContain("does not exist");
    put("specs/f/evidence/a.json", "{}");
    expect(stop()).toEqual({});
    put("specs/f/verification.md", "| R1.1 | FAIL | evidence/a.json | broken |\n");
    expect(stop().reason).toContain("R1.1 is FAIL");
  });
});
